
-- ======================================================
-- Tabelas de Instância do Projeto (Template → Instance)
-- ======================================================

-- 1. Metodologias vinculadas ao projeto
CREATE TABLE public.project_methodologies (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  methodology_id UUID NOT NULL REFERENCES public.methodologies(id) ON DELETE CASCADE,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE(project_id, methodology_id)
);

ALTER TABLE public.project_methodologies ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view project methodologies" ON public.project_methodologies
  FOR SELECT USING (
    has_role(auth.uid(), 'admin'::app_role)
    OR is_project_member(project_id, auth.uid())
  );

CREATE POLICY "Users can manage project methodologies" ON public.project_methodologies
  FOR ALL USING (
    has_role(auth.uid(), 'admin'::app_role)
    OR EXISTS (
      SELECT 1 FROM projects
      WHERE projects.id = project_methodologies.project_id
      AND (projects.user_id = auth.uid() OR projects.pm_po_id = auth.uid())
    )
  );

-- 2. Deliverables instanciados no projeto
CREATE TABLE public.project_deliverables (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  template_category_id UUID REFERENCES public.stage_categories(id) ON DELETE SET NULL,
  methodology_id UUID REFERENCES public.methodologies(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  description TEXT,
  color TEXT DEFAULT '#6366f1',
  icon TEXT,
  icon_url TEXT,
  "order" INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.project_deliverables ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view project deliverables" ON public.project_deliverables
  FOR SELECT USING (
    has_role(auth.uid(), 'admin'::app_role)
    OR is_project_member(project_id, auth.uid())
  );

CREATE POLICY "Users can manage project deliverables" ON public.project_deliverables
  FOR ALL USING (
    has_role(auth.uid(), 'admin'::app_role)
    OR EXISTS (
      SELECT 1 FROM projects
      WHERE projects.id = project_deliverables.project_id
      AND (projects.user_id = auth.uid() OR projects.pm_po_id = auth.uid())
    )
  );

CREATE TRIGGER update_project_deliverables_updated_at
  BEFORE UPDATE ON public.project_deliverables
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 3. Tasks instanciadas no projeto
CREATE TABLE public.project_tasks (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  deliverable_id UUID NOT NULL REFERENCES public.project_deliverables(id) ON DELETE CASCADE,
  template_stage_id UUID REFERENCES public.stages(id) ON DELETE SET NULL,
  template_agent_id UUID REFERENCES public.agents(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  description TEXT,
  is_plus BOOLEAN NOT NULL DEFAULT false,
  is_external BOOLEAN NOT NULL DEFAULT false,
  "order" INTEGER NOT NULL DEFAULT 0,
  assignee_id UUID,
  start_date DATE,
  end_date DATE,
  color TEXT,
  icon TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.project_tasks ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view project tasks" ON public.project_tasks
  FOR SELECT USING (
    has_role(auth.uid(), 'admin'::app_role)
    OR is_project_member(project_id, auth.uid())
  );

CREATE POLICY "Users can manage project tasks" ON public.project_tasks
  FOR ALL USING (
    has_role(auth.uid(), 'admin'::app_role)
    OR EXISTS (
      SELECT 1 FROM projects
      WHERE projects.id = project_tasks.project_id
      AND (projects.user_id = auth.uid() OR projects.pm_po_id = auth.uid())
    )
  );

CREATE TRIGGER update_project_tasks_updated_at
  BEFORE UPDATE ON public.project_tasks
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Indices para performance
CREATE INDEX idx_project_methodologies_project ON public.project_methodologies(project_id);
CREATE INDEX idx_project_deliverables_project ON public.project_deliverables(project_id);
CREATE INDEX idx_project_tasks_project ON public.project_tasks(project_id);
CREATE INDEX idx_project_tasks_deliverable ON public.project_tasks(deliverable_id);
