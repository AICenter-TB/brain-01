-- Add status column to project_stages to track completion
ALTER TABLE project_stages 
ADD COLUMN IF NOT EXISTS status text DEFAULT 'in_progress' CHECK (status IN ('pending', 'in_progress', 'completed', 'cancelled'));

-- Add completed_at column to track when stage was completed
ALTER TABLE project_stages 
ADD COLUMN IF NOT EXISTS completed_at timestamp with time zone;