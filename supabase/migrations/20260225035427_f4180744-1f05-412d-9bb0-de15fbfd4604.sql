
-- Add scoring columns to project_tasks for Task Plus Scoring Engine
ALTER TABLE public.project_tasks
  ADD COLUMN IF NOT EXISTS scoring_value numeric DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS scoring_criteria text DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS scoring_weight numeric DEFAULT 1;

-- Add index for quick plus task lookups
CREATE INDEX IF NOT EXISTS idx_project_tasks_is_plus ON public.project_tasks (project_id, is_plus) WHERE is_plus = true;

COMMENT ON COLUMN public.project_tasks.scoring_value IS 'Score value (0-100) for Task Plus scoring engine';
COMMENT ON COLUMN public.project_tasks.scoring_criteria IS 'Description of scoring criteria';
COMMENT ON COLUMN public.project_tasks.scoring_weight IS 'Weight multiplier for weighted average scoring';
