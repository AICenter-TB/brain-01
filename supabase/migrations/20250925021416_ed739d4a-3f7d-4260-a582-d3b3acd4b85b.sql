-- Create agents table for AI agents used in projects
CREATE TABLE public.agents (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  name text NOT NULL,
  description text,
  category text NOT NULL, -- e.g., 'Interview Creator', 'Content Strategy', 'Business', etc.
  status text NOT NULL DEFAULT 'available', -- 'available', 'busy', 'maintenance'
  capabilities text[] DEFAULT '{}',
  color text DEFAULT '#6366f1', -- for UI display
  icon text DEFAULT 'brain', -- icon identifier
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.agents ENABLE ROW LEVEL SECURITY;

-- Create policies for agents (public read, admin manage)
CREATE POLICY "Anyone can view agents" 
ON public.agents 
FOR SELECT 
USING (true);

-- Only admins can manage agents
CREATE POLICY "Admins can manage agents" 
ON public.agents 
FOR ALL 
USING (has_role(auth.uid(), 'admin'::app_role));

-- Create project_agents table to track which agents are used in which projects
CREATE TABLE public.project_agents (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  project_id uuid NOT NULL,
  agent_id uuid NOT NULL,
  status text NOT NULL DEFAULT 'assigned', -- 'assigned', 'working', 'completed'
  assigned_at timestamp with time zone DEFAULT now(),
  progress_percentage integer DEFAULT 0,
  last_activity timestamp with time zone DEFAULT now(),
  results_generated integer DEFAULT 0,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT project_agents_project_id_agent_id_unique UNIQUE (project_id, agent_id)
);

-- Enable RLS
ALTER TABLE public.project_agents ENABLE ROW LEVEL SECURITY;

-- Create policies for project_agents
CREATE POLICY "Users can view project agents for their projects" 
ON public.project_agents 
FOR SELECT 
USING (EXISTS (
  SELECT 1 FROM projects 
  WHERE projects.id = project_agents.project_id 
  AND projects.user_id = auth.uid()
));

CREATE POLICY "Users can manage project agents for their projects" 
ON public.project_agents 
FOR ALL 
USING (EXISTS (
  SELECT 1 FROM projects 
  WHERE projects.id = project_agents.project_id 
  AND projects.user_id = auth.uid()
));

-- Add update trigger for updated_at
CREATE TRIGGER update_agents_updated_at
BEFORE UPDATE ON public.agents
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_project_agents_updated_at
BEFORE UPDATE ON public.project_agents
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- Insert some sample agents
INSERT INTO public.agents (name, description, category, capabilities, color, icon) VALUES
('Interview Creator', 'Specializes in creating structured interviews and questionnaires', 'Discovery', '{"interview_design", "questionnaire_creation", "data_collection"}', '#e11d48', 'users'),
('Content Strategy', 'Develops comprehensive content strategies and plans', 'Strategy', '{"content_planning", "editorial_calendar", "content_optimization"}', '#059669', 'file-text'),
('Market Research', 'Conducts market analysis and competitive intelligence', 'Research', '{"market_analysis", "competitor_research", "trend_analysis"}', '#2563eb', 'search'),
('Digital Transformation', 'Guides digital transformation initiatives', 'Technology', '{"digital_strategy", "process_automation", "tech_implementation"}', '#7c3aed', 'zap'),
('Business Analyst', 'Analyzes business processes and requirements', 'Business', '{"process_analysis", "requirements_gathering", "business_modeling"}', '#dc2626', 'briefcase'),
('Data Analytics', 'Provides data analysis and insights', 'Analytics', '{"data_analysis", "reporting", "visualization", "insights"}', '#0891b2', 'bar-chart'),
('Innovation Catalyst', 'Drives innovation and creative problem solving', 'Innovation', '{"innovation_strategy", "creative_thinking", "problem_solving"}', '#ea580c', 'lightbulb'),
('Project Manager', 'Manages project timelines and deliverables', 'Management', '{"project_planning", "timeline_management", "resource_allocation"}', '#65a30d', 'calendar');