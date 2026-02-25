
-- =============================================
-- BUSINESS RULES: Progress Cascade Chain
-- Task → Deliverable % → Project %
-- Task → Stage status
-- =============================================

-- 1. Trigger: Task changes → recalculate Deliverable progress
DROP TRIGGER IF EXISTS trg_recalculate_deliverable_progress ON public.project_tasks;
CREATE TRIGGER trg_recalculate_deliverable_progress
  AFTER INSERT OR UPDATE OF status OR DELETE
  ON public.project_tasks
  FOR EACH ROW
  EXECUTE FUNCTION public.recalculate_deliverable_progress();

-- 2. Trigger: Task changes → recalculate Project progress
DROP TRIGGER IF EXISTS trg_recalculate_project_progress ON public.project_tasks;
CREATE TRIGGER trg_recalculate_project_progress
  AFTER INSERT OR UPDATE OF status OR DELETE
  ON public.project_tasks
  FOR EACH ROW
  EXECUTE FUNCTION public.recalculate_project_progress();

-- 3. Stage progress: add completion_percentage column if not exists
ALTER TABLE public.project_stages
  ADD COLUMN IF NOT EXISTS completion_percentage numeric DEFAULT 0;

-- 4. Function: Recalculate Stage progress based on tasks linked to deliverables in that stage
CREATE OR REPLACE FUNCTION public.recalculate_stage_progress()
  RETURNS trigger
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO 'public'
AS $function$
DECLARE
  rec RECORD;
BEGIN
  -- For each stage in the project, calculate progress from tasks
  -- Tasks are linked to deliverables; we use the stage order to map
  -- But since tasks don't have a direct stage_id, we update ALL stages 
  -- of the affected project based on their own status field
  FOR rec IN
    SELECT ps.id as stage_id,
           COUNT(pt.id) as total_tasks,
           COUNT(pt.id) FILTER (WHERE pt.status = 'completed') as completed_tasks
    FROM public.project_stages ps
    LEFT JOIN public.project_deliverables pd ON pd.project_id = ps.project_id
    LEFT JOIN public.project_tasks pt ON pt.deliverable_id = pd.id
    WHERE ps.project_id = CASE 
      WHEN TG_OP = 'DELETE' THEN OLD.project_id
      ELSE NEW.project_id
    END
    GROUP BY ps.id
  LOOP
    UPDATE public.project_stages
    SET completion_percentage = CASE
          WHEN rec.total_tasks > 0 
          THEN ROUND((rec.completed_tasks::numeric / rec.total_tasks::numeric) * 100, 1)
          ELSE 0
        END,
        status = CASE
          WHEN rec.total_tasks = 0 THEN COALESCE(status, 'pending')
          WHEN rec.completed_tasks = rec.total_tasks THEN 'completed'
          WHEN rec.completed_tasks > 0 THEN 'in_progress'
          ELSE 'pending'
        END,
        completed_at = CASE
          WHEN rec.total_tasks > 0 AND rec.completed_tasks = rec.total_tasks THEN COALESCE(completed_at, now())
          ELSE NULL
        END
    WHERE id = rec.stage_id;
  END LOOP;

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$function$;

-- 5. Trigger: Task changes → recalculate Stage progress
DROP TRIGGER IF EXISTS trg_recalculate_stage_progress ON public.project_tasks;
CREATE TRIGGER trg_recalculate_stage_progress
  AFTER INSERT OR UPDATE OF status OR DELETE
  ON public.project_tasks
  FOR EACH ROW
  EXECUTE FUNCTION public.recalculate_stage_progress();

-- 6. Cascade: When deliverable completion_percentage changes, ensure project % is fresh
CREATE OR REPLACE FUNCTION public.cascade_deliverable_to_project()
  RETURNS trigger
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO 'public'
AS $function$
DECLARE
  total_deliverables integer;
  completed_deliverables integer;
BEGIN
  -- Count completed deliverables for the project
  SELECT 
    COUNT(*),
    COUNT(*) FILTER (WHERE status = 'completed')
  INTO total_deliverables, completed_deliverables
  FROM public.project_deliverables
  WHERE project_id = NEW.project_id;

  -- Update project status based on deliverables
  UPDATE public.projects
  SET status = CASE
        WHEN total_deliverables > 0 AND completed_deliverables = total_deliverables THEN 'completed'
        WHEN completed_deliverables > 0 THEN 'active'
        ELSE status
      END,
      updated_at = now()
  WHERE id = NEW.project_id;

  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS trg_cascade_deliverable_to_project ON public.project_deliverables;
CREATE TRIGGER trg_cascade_deliverable_to_project
  AFTER UPDATE OF status, completion_percentage
  ON public.project_deliverables
  FOR EACH ROW
  EXECUTE FUNCTION public.cascade_deliverable_to_project();
