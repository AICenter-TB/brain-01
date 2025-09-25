-- Add foreign key constraint between project_actions and agents
ALTER TABLE public.project_actions 
ADD CONSTRAINT fk_project_actions_agents 
FOREIGN KEY (agent_id) REFERENCES public.agents(id);