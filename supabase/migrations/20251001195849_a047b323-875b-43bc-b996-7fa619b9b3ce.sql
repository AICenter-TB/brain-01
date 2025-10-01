-- Add new fields to agent_documents from agent_responses
ALTER TABLE agent_documents
ADD COLUMN IF NOT EXISTS project_action_id uuid REFERENCES project_actions(id) ON DELETE SET NULL,
ADD COLUMN IF NOT EXISTS metadata jsonb DEFAULT '{}'::jsonb,
ADD COLUMN IF NOT EXISTS status text DEFAULT 'generated';

-- Drop the agent_responses table
DROP TABLE IF EXISTS agent_responses CASCADE;