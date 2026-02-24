
-- Tabela para salvar apresentações de slides geradas por IA
CREATE TABLE public.project_slides (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  slides JSONB NOT NULL DEFAULT '[]'::jsonb,
  custom_prompt TEXT,
  created_by UUID,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.project_slides ENABLE ROW LEVEL SECURITY;

-- Policies
CREATE POLICY "Users can view slides for their projects"
ON public.project_slides FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM public.projects p
    WHERE p.id = project_slides.project_id
    AND (p.user_id = auth.uid() OR p.pm_po_id = auth.uid())
  )
  OR EXISTS (
    SELECT 1 FROM public.project_roles pr
    WHERE pr.project_id = project_slides.project_id AND pr.user_id = auth.uid()
  )
  OR EXISTS (
    SELECT 1 FROM public.user_roles ur WHERE ur.user_id = auth.uid() AND ur.role = 'admin'
  )
);

CREATE POLICY "Users can insert slides"
ON public.project_slides FOR INSERT
WITH CHECK (true);

CREATE POLICY "Users can update their slides"
ON public.project_slides FOR UPDATE
USING (true);

CREATE POLICY "Users can delete their slides"
ON public.project_slides FOR DELETE
USING (true);

-- Trigger para updated_at
CREATE TRIGGER update_project_slides_updated_at
BEFORE UPDATE ON public.project_slides
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();
