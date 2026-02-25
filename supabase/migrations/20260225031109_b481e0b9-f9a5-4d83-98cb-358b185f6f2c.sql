
-- Add progress_percentage column to projects
ALTER TABLE public.projects 
ADD COLUMN IF NOT EXISTS progress_percentage numeric DEFAULT 0;

-- Create function to recalculate project progress
CREATE OR REPLACE FUNCTION public.recalculate_project_progress()
RETURNS TRIGGER AS $$
DECLARE
  total_tasks integer;
  completed_tasks integer;
  new_progress numeric;
  target_project_id uuid;
BEGIN
  -- Determine which project_id to use
  IF TG_OP = 'DELETE' THEN
    target_project_id := OLD.project_id;
  ELSE
    target_project_id := NEW.project_id;
  END IF;

  -- Count total and completed tasks for the project
  SELECT 
    COUNT(*),
    COUNT(*) FILTER (WHERE status = 'completed')
  INTO total_tasks, completed_tasks
  FROM public.project_tasks
  WHERE project_id = target_project_id;

  -- Calculate percentage (avoid division by zero)
  IF total_tasks > 0 THEN
    new_progress := ROUND((completed_tasks::numeric / total_tasks::numeric) * 100, 1);
  ELSE
    new_progress := 0;
  END IF;

  -- Update the project's progress
  UPDATE public.projects
  SET progress_percentage = new_progress,
      updated_at = now()
  WHERE id = target_project_id;

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- Create trigger on project_tasks for INSERT, UPDATE, DELETE
DROP TRIGGER IF EXISTS trg_recalculate_project_progress ON public.project_tasks;
CREATE TRIGGER trg_recalculate_project_progress
AFTER INSERT OR UPDATE OF status OR DELETE ON public.project_tasks
FOR EACH ROW
EXECUTE FUNCTION public.recalculate_project_progress();
