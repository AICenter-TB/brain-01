
-- Create project_files table for centralized file management
CREATE TABLE public.project_files (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  deliverable_id uuid REFERENCES public.project_deliverables(id) ON DELETE SET NULL,
  task_id uuid REFERENCES public.project_tasks(id) ON DELETE SET NULL,
  file_name text NOT NULL,
  file_url text NOT NULL,
  file_path text NOT NULL,
  file_type text,
  file_size integer DEFAULT 0,
  description text,
  uploaded_by uuid NOT NULL,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.project_files ENABLE ROW LEVEL SECURITY;

-- Policies
CREATE POLICY "Admins can manage all project files"
  ON public.project_files FOR ALL
  USING (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Project members can view files"
  ON public.project_files FOR SELECT
  USING (is_project_member(project_id, auth.uid()));

CREATE POLICY "Project members can insert files"
  ON public.project_files FOR INSERT
  WITH CHECK (is_project_member(project_id, auth.uid()));

CREATE POLICY "File owners and project owners can update files"
  ON public.project_files FOR UPDATE
  USING (
    uploaded_by = auth.uid() OR
    EXISTS (SELECT 1 FROM projects WHERE id = project_files.project_id AND (user_id = auth.uid() OR pm_po_id = auth.uid()))
  );

CREATE POLICY "File owners and project owners can delete files"
  ON public.project_files FOR DELETE
  USING (
    uploaded_by = auth.uid() OR
    EXISTS (SELECT 1 FROM projects WHERE id = project_files.project_id AND (user_id = auth.uid() OR pm_po_id = auth.uid()))
  );

-- Index for performance
CREATE INDEX idx_project_files_project_id ON public.project_files(project_id);
CREATE INDEX idx_project_files_deliverable_id ON public.project_files(deliverable_id);
CREATE INDEX idx_project_files_task_id ON public.project_files(task_id);

-- Trigger for updated_at
CREATE TRIGGER update_project_files_updated_at
  BEFORE UPDATE ON public.project_files
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
