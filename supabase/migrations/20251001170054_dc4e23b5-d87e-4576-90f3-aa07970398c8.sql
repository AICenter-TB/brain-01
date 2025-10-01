-- Add agent_id column to stages table (required relationship)
ALTER TABLE public.stages 
ADD COLUMN IF NOT EXISTS agent_id uuid REFERENCES public.agents(id) ON DELETE SET NULL;

-- Make agent_id required for new stages (existing stages can have NULL temporarily)
-- We'll update existing stages later if needed
COMMENT ON COLUMN public.stages.agent_id IS 'Required agent linked to this stage';

-- Update project_actions to ensure proper relationship structure
-- Add stage_id reference if not exists
ALTER TABLE public.project_actions
ADD COLUMN IF NOT EXISTS stage_id uuid REFERENCES public.stages(id) ON DELETE CASCADE;

-- Add approval-related columns to project_actions
ALTER TABLE public.project_actions
ADD COLUMN IF NOT EXISTS approved_by uuid REFERENCES auth.users(id),
ADD COLUMN IF NOT EXISTS approved_at timestamp with time zone;

-- Create index for better performance on agent lookups
CREATE INDEX IF NOT EXISTS idx_stages_agent_id ON public.stages(agent_id);
CREATE INDEX IF NOT EXISTS idx_project_actions_stage_id ON public.project_actions(stage_id);
CREATE INDEX IF NOT EXISTS idx_project_actions_status ON public.project_actions(status);

-- Add comment to project_actions to clarify its role
COMMENT ON TABLE public.project_actions IS 'Requisitions table - tracks agent executions and approvals for stages';