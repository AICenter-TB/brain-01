-- Add estimated_time column to project_tasks
ALTER TABLE public.project_tasks
ADD COLUMN IF NOT EXISTS estimated_time text DEFAULT NULL;

-- Add comment for documentation
COMMENT ON COLUMN public.project_tasks.estimated_time IS 'Estimated duration for the task (e.g., 30 minutes, 2 hours)';