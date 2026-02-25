
-- 1. Create the global ENUM
DO $$ BEGIN
  CREATE TYPE public.progress_status AS ENUM (
    'not_started',
    'in_progress',
    'completed',
    'delayed',
    'blocked'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- 2. TASKS: drop triggers first, then migrate column
DROP TRIGGER IF EXISTS trg_recalculate_deliverable_progress ON public.project_tasks;
DROP TRIGGER IF EXISTS trg_recalculate_project_progress ON public.project_tasks;
DROP TRIGGER IF EXISTS trg_recalculate_stage_progress ON public.project_tasks;

ALTER TABLE public.project_tasks ADD COLUMN status_new public.progress_status DEFAULT 'not_started';
UPDATE public.project_tasks SET status_new = CASE
  WHEN status IN ('completed') THEN 'completed'::public.progress_status
  WHEN status IN ('in_progress', 'validating') THEN 'in_progress'::public.progress_status
  WHEN status IN ('delayed') THEN 'delayed'::public.progress_status
  WHEN status IN ('blocked') THEN 'blocked'::public.progress_status
  ELSE 'not_started'::public.progress_status
END;
ALTER TABLE public.project_tasks DROP COLUMN status;
ALTER TABLE public.project_tasks RENAME COLUMN status_new TO status;
ALTER TABLE public.project_tasks ALTER COLUMN status SET NOT NULL;
ALTER TABLE public.project_tasks ALTER COLUMN status SET DEFAULT 'not_started';

-- 3. DELIVERABLES: migrate
DROP TRIGGER IF EXISTS trg_cascade_deliverable_to_project ON public.project_deliverables;
ALTER TABLE public.project_deliverables ADD COLUMN status_new public.progress_status DEFAULT 'not_started';
UPDATE public.project_deliverables SET status_new = CASE
  WHEN status IN ('completed') THEN 'completed'::public.progress_status
  WHEN status IN ('in_progress') THEN 'in_progress'::public.progress_status
  ELSE 'not_started'::public.progress_status
END;
ALTER TABLE public.project_deliverables DROP COLUMN status;
ALTER TABLE public.project_deliverables RENAME COLUMN status_new TO status;
ALTER TABLE public.project_deliverables ALTER COLUMN status SET NOT NULL;
ALTER TABLE public.project_deliverables ALTER COLUMN status SET DEFAULT 'not_started';

-- 4. STAGES: migrate
ALTER TABLE public.project_stages ADD COLUMN status_new public.progress_status DEFAULT 'not_started';
UPDATE public.project_stages SET status_new = CASE
  WHEN status IN ('completed') THEN 'completed'::public.progress_status
  WHEN status IN ('in_progress') THEN 'in_progress'::public.progress_status
  ELSE 'not_started'::public.progress_status
END;
ALTER TABLE public.project_stages DROP COLUMN IF EXISTS status;
ALTER TABLE public.project_stages RENAME COLUMN status_new TO status;
ALTER TABLE public.project_stages ALTER COLUMN status SET DEFAULT 'not_started';

-- 5. Add completion_percentage to stages if not exists
ALTER TABLE public.project_stages ADD COLUMN IF NOT EXISTS completion_percentage numeric DEFAULT 0;

-- 6. Recreate all trigger functions with enum-aware logic
CREATE OR REPLACE FUNCTION public.recalculate_project_progress()
  RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE
  total_tasks integer; completed_tasks integer; new_progress numeric; target_project_id uuid;
BEGIN
  target_project_id := CASE WHEN TG_OP = 'DELETE' THEN OLD.project_id ELSE NEW.project_id END;
  SELECT COUNT(*), COUNT(*) FILTER (WHERE status = 'completed')
    INTO total_tasks, completed_tasks FROM public.project_tasks WHERE project_id = target_project_id;
  new_progress := CASE WHEN total_tasks > 0 THEN ROUND((completed_tasks::numeric / total_tasks::numeric) * 100, 1) ELSE 0 END;
  UPDATE public.projects SET progress_percentage = new_progress, updated_at = now() WHERE id = target_project_id;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF; RETURN NEW;
END; $function$;

CREATE OR REPLACE FUNCTION public.recalculate_deliverable_progress()
  RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE
  total_tasks integer; completed_tasks integer; new_progress numeric; target_deliverable_id uuid;
BEGIN
  target_deliverable_id := CASE WHEN TG_OP = 'DELETE' THEN OLD.deliverable_id ELSE NEW.deliverable_id END;
  IF target_deliverable_id IS NULL THEN
    IF TG_OP = 'DELETE' THEN RETURN OLD; END IF; RETURN NEW;
  END IF;
  SELECT COUNT(*), COUNT(*) FILTER (WHERE status = 'completed')
    INTO total_tasks, completed_tasks FROM public.project_tasks WHERE deliverable_id = target_deliverable_id;
  new_progress := CASE WHEN total_tasks > 0 THEN ROUND((completed_tasks::numeric / total_tasks::numeric) * 100, 1) ELSE 0 END;
  UPDATE public.project_deliverables SET completion_percentage = new_progress,
    status = CASE WHEN total_tasks = 0 THEN 'not_started'::progress_status WHEN completed_tasks = total_tasks THEN 'completed'::progress_status WHEN completed_tasks > 0 THEN 'in_progress'::progress_status ELSE 'not_started'::progress_status END,
    updated_at = now() WHERE id = target_deliverable_id;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF; RETURN NEW;
END; $function$;

CREATE OR REPLACE FUNCTION public.recalculate_stage_progress()
  RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE rec RECORD;
BEGIN
  FOR rec IN
    SELECT ps.id as stage_id, COUNT(pt.id) as total_tasks, COUNT(pt.id) FILTER (WHERE pt.status = 'completed') as completed_tasks
    FROM public.project_stages ps
    LEFT JOIN public.project_deliverables pd ON pd.project_id = ps.project_id
    LEFT JOIN public.project_tasks pt ON pt.deliverable_id = pd.id
    WHERE ps.project_id = CASE WHEN TG_OP = 'DELETE' THEN OLD.project_id ELSE NEW.project_id END
    GROUP BY ps.id
  LOOP
    UPDATE public.project_stages SET
      completion_percentage = CASE WHEN rec.total_tasks > 0 THEN ROUND((rec.completed_tasks::numeric / rec.total_tasks::numeric) * 100, 1) ELSE 0 END,
      status = CASE WHEN rec.total_tasks = 0 THEN 'not_started'::progress_status WHEN rec.completed_tasks = rec.total_tasks THEN 'completed'::progress_status WHEN rec.completed_tasks > 0 THEN 'in_progress'::progress_status ELSE 'not_started'::progress_status END,
      completed_at = CASE WHEN rec.total_tasks > 0 AND rec.completed_tasks = rec.total_tasks THEN COALESCE(completed_at, now()) ELSE NULL END
    WHERE id = rec.stage_id;
  END LOOP;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF; RETURN NEW;
END; $function$;

CREATE OR REPLACE FUNCTION public.cascade_deliverable_to_project()
  RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE total_deliverables integer; completed_deliverables integer;
BEGIN
  SELECT COUNT(*), COUNT(*) FILTER (WHERE status = 'completed')
    INTO total_deliverables, completed_deliverables FROM public.project_deliverables WHERE project_id = NEW.project_id;
  UPDATE public.projects SET
    status = CASE WHEN total_deliverables > 0 AND completed_deliverables = total_deliverables THEN 'completed' WHEN completed_deliverables > 0 THEN 'active' ELSE status END,
    updated_at = now() WHERE id = NEW.project_id;
  RETURN NEW;
END; $function$;

-- 7. Recreate all triggers
CREATE TRIGGER trg_recalculate_deliverable_progress
  AFTER INSERT OR UPDATE OF status OR DELETE ON public.project_tasks
  FOR EACH ROW EXECUTE FUNCTION public.recalculate_deliverable_progress();

CREATE TRIGGER trg_recalculate_project_progress
  AFTER INSERT OR UPDATE OF status OR DELETE ON public.project_tasks
  FOR EACH ROW EXECUTE FUNCTION public.recalculate_project_progress();

CREATE TRIGGER trg_recalculate_stage_progress
  AFTER INSERT OR UPDATE OF status OR DELETE ON public.project_tasks
  FOR EACH ROW EXECUTE FUNCTION public.recalculate_stage_progress();

CREATE TRIGGER trg_cascade_deliverable_to_project
  AFTER UPDATE OF status, completion_percentage ON public.project_deliverables
  FOR EACH ROW EXECUTE FUNCTION public.cascade_deliverable_to_project();
