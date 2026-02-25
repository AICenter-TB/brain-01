
-- Add missing columns to project_deliverables for deliverable management
ALTER TABLE public.project_deliverables
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'pending',
  ADD COLUMN IF NOT EXISTS due_date date,
  ADD COLUMN IF NOT EXISTS completion_percentage numeric NOT NULL DEFAULT 0;

-- Create trigger to auto-recalculate deliverable completion based on its tasks
CREATE OR REPLACE FUNCTION public.recalculate_deliverable_progress()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $$
DECLARE
  total_tasks integer;
  completed_tasks integer;
  new_progress numeric;
  target_deliverable_id uuid;
BEGIN
  IF TG_OP = 'DELETE' THEN
    target_deliverable_id := OLD.deliverable_id;
  ELSE
    target_deliverable_id := NEW.deliverable_id;
  END IF;

  SELECT 
    COUNT(*),
    COUNT(*) FILTER (WHERE status = 'completed')
  INTO total_tasks, completed_tasks
  FROM public.project_tasks
  WHERE deliverable_id = target_deliverable_id;

  IF total_tasks > 0 THEN
    new_progress := ROUND((completed_tasks::numeric / total_tasks::numeric) * 100, 1);
  ELSE
    new_progress := 0;
  END IF;

  UPDATE public.project_deliverables
  SET completion_percentage = new_progress,
      status = CASE
        WHEN total_tasks = 0 THEN 'pending'
        WHEN completed_tasks = total_tasks THEN 'completed'
        WHEN completed_tasks > 0 THEN 'in_progress'
        ELSE 'pending'
      END,
      updated_at = now()
  WHERE id = target_deliverable_id;

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;

-- Create trigger on project_tasks for deliverable progress
DROP TRIGGER IF EXISTS trg_recalculate_deliverable_progress ON public.project_tasks;
CREATE TRIGGER trg_recalculate_deliverable_progress
  AFTER INSERT OR UPDATE OF status OR DELETE
  ON public.project_tasks
  FOR EACH ROW
  EXECUTE FUNCTION public.recalculate_deliverable_progress();
