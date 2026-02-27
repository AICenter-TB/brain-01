
-- Junction table for deliverable assignees (multiple responsáveis per deliverable)
CREATE TABLE public.project_deliverable_assignees (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  deliverable_id UUID NOT NULL REFERENCES public.project_deliverables(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Unique constraint to prevent duplicates
ALTER TABLE public.project_deliverable_assignees ADD CONSTRAINT unique_deliverable_user UNIQUE (deliverable_id, user_id);

-- Enable RLS
ALTER TABLE public.project_deliverable_assignees ENABLE ROW LEVEL SECURITY;

-- Policy: project members can manage deliverable assignees
CREATE POLICY "Project members can manage deliverable assignees"
  ON public.project_deliverable_assignees
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.project_deliverables pd
      JOIN public.projects p ON p.id = pd.project_id
      WHERE pd.id = project_deliverable_assignees.deliverable_id
      AND (p.user_id = auth.uid() OR p.pm_po_id = auth.uid())
    )
    OR has_role(auth.uid(), 'admin'::app_role)
  );

CREATE POLICY "Project members can view deliverable assignees"
  ON public.project_deliverable_assignees
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.project_deliverables pd
      JOIN public.projects p ON p.id = pd.project_id
      WHERE pd.id = project_deliverable_assignees.deliverable_id
      AND is_project_member(pd.project_id, auth.uid())
    )
    OR has_role(auth.uid(), 'admin'::app_role)
  );

-- Junction table for task assignees (multiple responsáveis per task)
CREATE TABLE public.project_task_assignees (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  task_id UUID NOT NULL REFERENCES public.project_tasks(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Unique constraint
ALTER TABLE public.project_task_assignees ADD CONSTRAINT unique_task_user UNIQUE (task_id, user_id);

-- Enable RLS
ALTER TABLE public.project_task_assignees ENABLE ROW LEVEL SECURITY;

-- Policy: project members can manage task assignees
CREATE POLICY "Project members can manage task assignees"
  ON public.project_task_assignees
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.project_tasks pt
      JOIN public.project_deliverables pd ON pd.id = pt.deliverable_id
      JOIN public.projects p ON p.id = pd.project_id
      WHERE pt.id = project_task_assignees.task_id
      AND (p.user_id = auth.uid() OR p.pm_po_id = auth.uid())
    )
    OR has_role(auth.uid(), 'admin'::app_role)
  );

CREATE POLICY "Project members can view task assignees"
  ON public.project_task_assignees
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.project_tasks pt
      JOIN public.project_deliverables pd ON pd.id = pt.deliverable_id
      JOIN public.projects p ON p.id = pd.project_id
      WHERE pt.id = project_task_assignees.task_id
      AND is_project_member(pd.project_id, auth.uid())
    )
    OR has_role(auth.uid(), 'admin'::app_role)
  );

-- Create indexes for performance
CREATE INDEX idx_deliverable_assignees_deliverable ON public.project_deliverable_assignees(deliverable_id);
CREATE INDEX idx_deliverable_assignees_user ON public.project_deliverable_assignees(user_id);
CREATE INDEX idx_task_assignees_task ON public.project_task_assignees(task_id);
CREATE INDEX idx_task_assignees_user ON public.project_task_assignees(user_id);
