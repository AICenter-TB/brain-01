-- Add agent_type column to agents table
ALTER TABLE agents 
ADD COLUMN agent_type text NOT NULL DEFAULT 'internal' CHECK (agent_type IN ('internal', 'external'));

-- Update all existing agents to be internal
UPDATE agents SET agent_type = 'internal' WHERE agent_type IS NULL OR agent_type = '';

-- Add comment for documentation
COMMENT ON COLUMN agents.agent_type IS 'Type of agent: internal (default) or external';