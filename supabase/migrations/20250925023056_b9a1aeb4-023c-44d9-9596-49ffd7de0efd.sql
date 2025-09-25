-- Add prompt field to agents table
ALTER TABLE public.agents 
ADD COLUMN prompt text;

-- Create project_actions table for managing project steps
CREATE TABLE public.project_actions (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  project_id uuid NOT NULL,
  agent_id uuid NOT NULL,
  title text NOT NULL,
  description text,
  priority text NOT NULL DEFAULT 'medium',
  status text NOT NULL DEFAULT 'pending',
  required_info text[],
  estimated_duration text,
  external_research_type text,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  completed_at timestamp with time zone
);

-- Enable RLS on project_actions
ALTER TABLE public.project_actions ENABLE ROW LEVEL SECURITY;

-- Create policies for project_actions
CREATE POLICY "Users can manage actions for their projects" 
ON public.project_actions 
FOR ALL 
USING (
  EXISTS (
    SELECT 1 FROM public.projects 
    WHERE projects.id = project_actions.project_id 
    AND projects.user_id = auth.uid()
  )
);

-- Add trigger for updated_at
CREATE TRIGGER update_project_actions_updated_at
  BEFORE UPDATE ON public.project_actions
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

-- Insert sample project actions
INSERT INTO public.project_actions (project_id, agent_id, title, description, priority, required_info, estimated_duration, external_research_type) 
SELECT 
  p.id as project_id,
  a.id as agent_id,
  CASE 
    WHEN a.name = 'Discovery Agent' THEN 'Competitor Analysis'
    WHEN a.name = 'Research Agent' THEN 'Market Trends Research'
    WHEN a.name = 'Strategy Agent' THEN 'Strategic Planning'
    ELSE a.name || ' Analysis'
  END as title,
  CASE 
    WHEN a.name = 'Discovery Agent' THEN 'Start external research analyzing your main competitors'
    WHEN a.name = 'Research Agent' THEN 'Identify emerging trends in your sector'
    WHEN a.name = 'Strategy Agent' THEN 'Develop strategic recommendations'
    ELSE 'Perform ' || a.name || ' analysis for the project'
  END as description,
  CASE 
    WHEN a.name IN ('Discovery Agent', 'Strategy Agent') THEN 'high'
    ELSE 'medium'
  END as priority,
  CASE 
    WHEN a.name = 'Discovery Agent' THEN ARRAY['Competitor list', 'Market segment']
    WHEN a.name = 'Research Agent' THEN ARRAY['Industry sector', 'Target market']
    ELSE ARRAY['Project scope', 'Objectives']
  END as required_info,
  CASE 
    WHEN a.name = 'Discovery Agent' THEN '30-45 min'
    WHEN a.name = 'Research Agent' THEN '20-30 min'
    ELSE '25-40 min'
  END as estimated_duration,
  'External Research' as external_research_type
FROM public.projects p
CROSS JOIN (SELECT * FROM public.agents LIMIT 3) a
WHERE p.user_id IS NOT NULL
LIMIT 10;