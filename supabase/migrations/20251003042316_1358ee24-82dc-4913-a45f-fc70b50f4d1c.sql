-- Create kanban table
CREATE TABLE IF NOT EXISTS public.kanban (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Create kanban_columns table
CREATE TABLE IF NOT EXISTS public.kanban_columns (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  kanban_id UUID NOT NULL REFERENCES public.kanban(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  position INTEGER NOT NULL DEFAULT 0,
  color TEXT DEFAULT '#6366f1',
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Create kanban_tasks table
CREATE TABLE IF NOT EXISTS public.kanban_tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  column_id UUID NOT NULL REFERENCES public.kanban_columns(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT,
  status TEXT NOT NULL DEFAULT 'open',
  priority TEXT NOT NULL DEFAULT 'medium',
  color TEXT DEFAULT '#6366f1',
  position INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.kanban ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kanban_columns ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kanban_tasks ENABLE ROW LEVEL SECURITY;

-- RLS Policies for kanban
CREATE POLICY "Users can manage kanbans for their projects"
ON public.kanban
FOR ALL
USING (
  EXISTS (
    SELECT 1 FROM public.projects
    WHERE projects.id = kanban.project_id
    AND projects.user_id = auth.uid()
  )
);

-- RLS Policies for kanban_columns
CREATE POLICY "Users can manage columns for their kanbans"
ON public.kanban_columns
FOR ALL
USING (
  EXISTS (
    SELECT 1 FROM public.kanban
    INNER JOIN public.projects ON projects.id = kanban.project_id
    WHERE kanban.id = kanban_columns.kanban_id
    AND projects.user_id = auth.uid()
  )
);

-- RLS Policies for kanban_tasks
CREATE POLICY "Users can manage tasks for their kanbans"
ON public.kanban_tasks
FOR ALL
USING (
  EXISTS (
    SELECT 1 FROM public.kanban_columns
    INNER JOIN public.kanban ON kanban.id = kanban_columns.kanban_id
    INNER JOIN public.projects ON projects.id = kanban.project_id
    WHERE kanban_columns.id = kanban_tasks.column_id
    AND projects.user_id = auth.uid()
  )
);

-- Create indexes for better performance
CREATE INDEX IF NOT EXISTS idx_kanban_project_id ON public.kanban(project_id);
CREATE INDEX IF NOT EXISTS idx_kanban_columns_kanban_id ON public.kanban_columns(kanban_id);
CREATE INDEX IF NOT EXISTS idx_kanban_tasks_column_id ON public.kanban_tasks(column_id);

-- Create trigger for updated_at
CREATE TRIGGER update_kanban_updated_at
BEFORE UPDATE ON public.kanban
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_kanban_columns_updated_at
BEFORE UPDATE ON public.kanban_columns
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_kanban_tasks_updated_at
BEFORE UPDATE ON public.kanban_tasks
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();