-- Garantir que a exclusão de agentes funcione corretamente

-- Primeiro, vamos ajustar as foreign keys relacionadas para usar CASCADE
-- quando um agente for deletado, seus relacionamentos também devem ser removidos

-- Remover constraint antiga se existir e recriar com CASCADE
DO $$ 
BEGIN
  -- agent_documents -> agents
  IF EXISTS (
    SELECT 1 FROM information_schema.table_constraints 
    WHERE constraint_name LIKE '%agent_documents_agent_id%' 
    AND table_name = 'agent_documents'
  ) THEN
    ALTER TABLE agent_documents 
    DROP CONSTRAINT IF EXISTS agent_documents_agent_id_fkey;
  END IF;
  
  ALTER TABLE agent_documents
  ADD CONSTRAINT agent_documents_agent_id_fkey 
  FOREIGN KEY (agent_id) 
  REFERENCES agents(id) 
  ON DELETE CASCADE;

  -- agent_chat_messages -> agents
  IF EXISTS (
    SELECT 1 FROM information_schema.table_constraints 
    WHERE constraint_name LIKE '%agent_chat_messages_agent_id%' 
    AND table_name = 'agent_chat_messages'
  ) THEN
    ALTER TABLE agent_chat_messages 
    DROP CONSTRAINT IF EXISTS agent_chat_messages_agent_id_fkey;
  END IF;
  
  ALTER TABLE agent_chat_messages
  ADD CONSTRAINT agent_chat_messages_agent_id_fkey 
  FOREIGN KEY (agent_id) 
  REFERENCES agents(id) 
  ON DELETE CASCADE;

  -- project_agents -> agents
  IF EXISTS (
    SELECT 1 FROM information_schema.table_constraints 
    WHERE constraint_name LIKE '%project_agents_agent_id%' 
    AND table_name = 'project_agents'
  ) THEN
    ALTER TABLE project_agents 
    DROP CONSTRAINT IF EXISTS project_agents_agent_id_fkey;
  END IF;
  
  ALTER TABLE project_agents
  ADD CONSTRAINT project_agents_agent_id_fkey 
  FOREIGN KEY (agent_id) 
  REFERENCES agents(id) 
  ON DELETE CASCADE;

  -- project_actions -> agents
  IF EXISTS (
    SELECT 1 FROM information_schema.table_constraints 
    WHERE constraint_name LIKE '%project_actions_agent_id%' 
    AND table_name = 'project_actions'
  ) THEN
    ALTER TABLE project_actions 
    DROP CONSTRAINT IF EXISTS project_actions_agent_id_fkey;
  END IF;
  
  ALTER TABLE project_actions
  ADD CONSTRAINT project_actions_agent_id_fkey 
  FOREIGN KEY (agent_id) 
  REFERENCES agents(id) 
  ON DELETE CASCADE;

  -- stages -> agents
  IF EXISTS (
    SELECT 1 FROM information_schema.table_constraints 
    WHERE constraint_name LIKE '%stages_agent_id%' 
    AND table_name = 'stages'
  ) THEN
    ALTER TABLE stages 
    DROP CONSTRAINT IF EXISTS stages_agent_id_fkey;
  END IF;
  
  ALTER TABLE stages
  ADD CONSTRAINT stages_agent_id_fkey 
  FOREIGN KEY (agent_id) 
  REFERENCES agents(id) 
  ON DELETE SET NULL;

  -- stage_completion_requests -> agents
  IF EXISTS (
    SELECT 1 FROM information_schema.table_constraints 
    WHERE constraint_name LIKE '%stage_completion_requests_agent_id%' 
    AND table_name = 'stage_completion_requests'
  ) THEN
    ALTER TABLE stage_completion_requests 
    DROP CONSTRAINT IF EXISTS stage_completion_requests_agent_id_fkey;
  END IF;
  
  ALTER TABLE stage_completion_requests
  ADD CONSTRAINT stage_completion_requests_agent_id_fkey 
  FOREIGN KEY (agent_id) 
  REFERENCES agents(id) 
  ON DELETE CASCADE;
END $$;