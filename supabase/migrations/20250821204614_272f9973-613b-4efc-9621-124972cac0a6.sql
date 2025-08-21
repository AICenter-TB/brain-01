-- Create user profiles table
CREATE TABLE public.profiles (
  id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name TEXT,
  email TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  PRIMARY KEY (id)
);

-- Enable RLS on profiles
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

-- Create projects table
CREATE TABLE public.projects (
  id UUID NOT NULL DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  nome TEXT NOT NULL,
  cliente TEXT,
  tipo_projeto TEXT,
  descricao TEXT,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'active', 'completed', 'archived')),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  PRIMARY KEY (id)
);

-- Enable RLS on projects
ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;

-- Create project team members table
CREATE TABLE public.project_team_members (
  id UUID NOT NULL DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  nome TEXT NOT NULL,
  email TEXT NOT NULL,
  cargo TEXT NOT NULL,
  papel TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  PRIMARY KEY (id)
);

-- Enable RLS on project team members
ALTER TABLE public.project_team_members ENABLE ROW LEVEL SECURITY;

-- Create project stages table
CREATE TABLE public.project_stages (
  id UUID NOT NULL DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  nome TEXT NOT NULL,
  descricao TEXT,
  inicio DATE NOT NULL,
  fim_previsto DATE NOT NULL,
  responsavel_email TEXT,
  agentes_ia TEXT[] DEFAULT '{}',
  ordem INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  PRIMARY KEY (id)
);

-- Enable RLS on project stages
ALTER TABLE public.project_stages ENABLE ROW LEVEL SECURITY;

-- Create project scope areas table
CREATE TABLE public.project_scope_areas (
  id UUID NOT NULL DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  area TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  PRIMARY KEY (id)
);

-- Enable RLS on project scope areas
ALTER TABLE public.project_scope_areas ENABLE ROW LEVEL SECURITY;

-- Create project objectives table
CREATE TABLE public.project_objectives (
  id UUID NOT NULL DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  objetivo TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  PRIMARY KEY (id)
);

-- Enable RLS on project objectives
ALTER TABLE public.project_objectives ENABLE ROW LEVEL SECURITY;

-- Create project priorities table
CREATE TABLE public.project_priorities (
  id UUID NOT NULL DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  prioridade TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  PRIMARY KEY (id)
);

-- Enable RLS on project priorities
ALTER TABLE public.project_priorities ENABLE ROW LEVEL SECURITY;

-- Create project preferences table
CREATE TABLE public.project_preferences (
  id UUID NOT NULL DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  estilo_comunicacao TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  PRIMARY KEY (id)
);

-- Enable RLS on project preferences
ALTER TABLE public.project_preferences ENABLE ROW LEVEL SECURITY;

-- Create function to automatically create user profile
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (id, display_name, email)
  VALUES (NEW.id, NEW.raw_user_meta_data->>'display_name', NEW.email);
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Create trigger for automatic profile creation
CREATE OR REPLACE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Create function to update timestamps
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create triggers for automatic timestamp updates
CREATE TRIGGER update_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_projects_updated_at
  BEFORE UPDATE ON public.projects
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- RLS Policies for profiles
CREATE POLICY "Users can view their own profile" ON public.profiles
  FOR SELECT USING (auth.uid() = id);

CREATE POLICY "Users can update their own profile" ON public.profiles
  FOR UPDATE USING (auth.uid() = id);

CREATE POLICY "Users can insert their own profile" ON public.profiles
  FOR INSERT WITH CHECK (auth.uid() = id);

-- RLS Policies for projects
CREATE POLICY "Users can view their own projects" ON public.projects
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can create their own projects" ON public.projects
  FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own projects" ON public.projects
  FOR UPDATE USING (auth.uid() = user_id);

CREATE POLICY "Users can delete their own projects" ON public.projects
  FOR DELETE USING (auth.uid() = user_id);

-- RLS Policies for project team members
CREATE POLICY "Users can view team members of their projects" ON public.project_team_members
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.projects 
      WHERE projects.id = project_team_members.project_id 
      AND projects.user_id = auth.uid()
    )
  );

CREATE POLICY "Users can manage team members of their projects" ON public.project_team_members
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM public.projects 
      WHERE projects.id = project_team_members.project_id 
      AND projects.user_id = auth.uid()
    )
  );

-- RLS Policies for project stages
CREATE POLICY "Users can view stages of their projects" ON public.project_stages
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.projects 
      WHERE projects.id = project_stages.project_id 
      AND projects.user_id = auth.uid()
    )
  );

CREATE POLICY "Users can manage stages of their projects" ON public.project_stages
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM public.projects 
      WHERE projects.id = project_stages.project_id 
      AND projects.user_id = auth.uid()
    )
  );

-- RLS Policies for project scope areas
CREATE POLICY "Users can view scope areas of their projects" ON public.project_scope_areas
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.projects 
      WHERE projects.id = project_scope_areas.project_id 
      AND projects.user_id = auth.uid()
    )
  );

CREATE POLICY "Users can manage scope areas of their projects" ON public.project_scope_areas
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM public.projects 
      WHERE projects.id = project_scope_areas.project_id 
      AND projects.user_id = auth.uid()
    )
  );

-- RLS Policies for project objectives
CREATE POLICY "Users can view objectives of their projects" ON public.project_objectives
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.projects 
      WHERE projects.id = project_objectives.project_id 
      AND projects.user_id = auth.uid()
    )
  );

CREATE POLICY "Users can manage objectives of their projects" ON public.project_objectives
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM public.projects 
      WHERE projects.id = project_objectives.project_id 
      AND projects.user_id = auth.uid()
    )
  );

-- RLS Policies for project priorities
CREATE POLICY "Users can view priorities of their projects" ON public.project_priorities
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.projects 
      WHERE projects.id = project_priorities.project_id 
      AND projects.user_id = auth.uid()
    )
  );

CREATE POLICY "Users can manage priorities of their projects" ON public.project_priorities
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM public.projects 
      WHERE projects.id = project_priorities.project_id 
      AND projects.user_id = auth.uid()
    )
  );

-- RLS Policies for project preferences
CREATE POLICY "Users can view preferences of their projects" ON public.project_preferences
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.projects 
      WHERE projects.id = project_preferences.project_id 
      AND projects.user_id = auth.uid()
    )
  );

CREATE POLICY "Users can manage preferences of their projects" ON public.project_preferences
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM public.projects 
      WHERE projects.id = project_preferences.project_id 
      AND projects.user_id = auth.uid()
    )
  );

-- Create indexes for better performance
CREATE INDEX idx_projects_user_id ON public.projects(user_id);
CREATE INDEX idx_projects_status ON public.projects(status);
CREATE INDEX idx_project_team_members_project_id ON public.project_team_members(project_id);
CREATE INDEX idx_project_stages_project_id ON public.project_stages(project_id);
CREATE INDEX idx_project_scope_areas_project_id ON public.project_scope_areas(project_id);
CREATE INDEX idx_project_objectives_project_id ON public.project_objectives(project_id);
CREATE INDEX idx_project_priorities_project_id ON public.project_priorities(project_id);
CREATE INDEX idx_project_preferences_project_id ON public.project_preferences(project_id);