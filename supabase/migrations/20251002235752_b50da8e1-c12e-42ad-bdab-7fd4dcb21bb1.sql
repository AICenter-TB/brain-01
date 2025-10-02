-- Remove existing foreign key constraints that reference agents table
ALTER TABLE project_actions 
DROP CONSTRAINT IF EXISTS fk_project_actions_agents,
DROP CONSTRAINT IF EXISTS project_actions_agent_id_fkey;

ALTER TABLE agent_documents 
DROP CONSTRAINT IF EXISTS agent_documents_agent_id_fkey;

ALTER TABLE agent_chat_messages 
DROP CONSTRAINT IF EXISTS agent_chat_messages_agent_id_fkey;

ALTER TABLE project_agents 
DROP CONSTRAINT IF EXISTS project_agents_agent_id_fkey;

ALTER TABLE stage_completion_requests 
DROP CONSTRAINT IF EXISTS stage_completion_requests_agent_id_fkey;

ALTER TABLE stages 
DROP CONSTRAINT IF EXISTS stages_agent_id_fkey;

-- Add new foreign key constraints with ON DELETE CASCADE
ALTER TABLE project_actions
ADD CONSTRAINT project_actions_agent_id_fkey 
FOREIGN KEY (agent_id) 
REFERENCES agents(id) 
ON DELETE CASCADE;

ALTER TABLE agent_documents
ADD CONSTRAINT agent_documents_agent_id_fkey 
FOREIGN KEY (agent_id) 
REFERENCES agents(id) 
ON DELETE CASCADE;

ALTER TABLE agent_chat_messages
ADD CONSTRAINT agent_chat_messages_agent_id_fkey 
FOREIGN KEY (agent_id) 
REFERENCES agents(id) 
ON DELETE CASCADE;

ALTER TABLE project_agents
ADD CONSTRAINT project_agents_agent_id_fkey 
FOREIGN KEY (agent_id) 
REFERENCES agents(id) 
ON DELETE CASCADE;

ALTER TABLE stage_completion_requests
ADD CONSTRAINT stage_completion_requests_agent_id_fkey 
FOREIGN KEY (agent_id) 
REFERENCES agents(id) 
ON DELETE CASCADE;

-- For stages table, use ON DELETE SET NULL since agent_id is nullable
ALTER TABLE stages
ADD CONSTRAINT stages_agent_id_fkey 
FOREIGN KEY (agent_id) 
REFERENCES agents(id) 
ON DELETE SET NULL;