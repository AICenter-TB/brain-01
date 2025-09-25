-- Create table to store agent responses
CREATE TABLE public.agent_responses (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  project_action_id uuid NOT NULL,
  agent_id uuid NOT NULL,
  project_id uuid NOT NULL,
  response_content text NOT NULL,
  status text NOT NULL DEFAULT 'generated',
  metadata jsonb DEFAULT '{}',
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);

-- Enable RLS on agent_responses
ALTER TABLE public.agent_responses ENABLE ROW LEVEL SECURITY;

-- Create policies for agent_responses
CREATE POLICY "Users can manage responses for their projects" 
ON public.agent_responses 
FOR ALL 
USING (
  EXISTS (
    SELECT 1 FROM public.projects 
    WHERE projects.id = agent_responses.project_id 
    AND projects.user_id = auth.uid()
  )
);

-- Add foreign key constraints
ALTER TABLE public.agent_responses 
ADD CONSTRAINT fk_agent_responses_project_action 
FOREIGN KEY (project_action_id) REFERENCES public.project_actions(id);

ALTER TABLE public.agent_responses 
ADD CONSTRAINT fk_agent_responses_agent 
FOREIGN KEY (agent_id) REFERENCES public.agents(id);

ALTER TABLE public.agent_responses 
ADD CONSTRAINT fk_agent_responses_project 
FOREIGN KEY (project_id) REFERENCES public.projects(id);

-- Add trigger for updated_at
CREATE TRIGGER update_agent_responses_updated_at
  BEFORE UPDATE ON public.agent_responses
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();