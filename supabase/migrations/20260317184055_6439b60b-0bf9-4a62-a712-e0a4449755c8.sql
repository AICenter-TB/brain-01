-- Make deliverable_id nullable to support free tasks (tasks not assigned to any deliverable)
ALTER TABLE public.project_tasks ALTER COLUMN deliverable_id DROP NOT NULL;