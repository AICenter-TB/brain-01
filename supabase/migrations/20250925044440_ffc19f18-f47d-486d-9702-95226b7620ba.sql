-- Make project_action_id optional in agent_responses table for chat functionality
ALTER TABLE public.agent_responses 
ALTER COLUMN project_action_id DROP NOT NULL;