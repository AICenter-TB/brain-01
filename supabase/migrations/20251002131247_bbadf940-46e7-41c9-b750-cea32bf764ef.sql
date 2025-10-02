-- Create mind_maps table
CREATE TABLE public.mind_maps (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  custom_prompt TEXT,
  nodes JSONB NOT NULL DEFAULT '[]'::jsonb,
  edges JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.mind_maps ENABLE ROW LEVEL SECURITY;

-- Create policies
CREATE POLICY "Users can view mind maps for their projects"
ON public.mind_maps
FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM public.projects
    WHERE projects.id = mind_maps.project_id
    AND projects.user_id = auth.uid()
  )
);

CREATE POLICY "Users can create mind maps for their projects"
ON public.mind_maps
FOR INSERT
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.projects
    WHERE projects.id = mind_maps.project_id
    AND projects.user_id = auth.uid()
  )
);

CREATE POLICY "Users can update mind maps for their projects"
ON public.mind_maps
FOR UPDATE
USING (
  EXISTS (
    SELECT 1 FROM public.projects
    WHERE projects.id = mind_maps.project_id
    AND projects.user_id = auth.uid()
  )
);

CREATE POLICY "Users can delete mind maps for their projects"
ON public.mind_maps
FOR DELETE
USING (
  EXISTS (
    SELECT 1 FROM public.projects
    WHERE projects.id = mind_maps.project_id
    AND projects.user_id = auth.uid()
  )
);

-- Add trigger for updated_at
CREATE TRIGGER update_mind_maps_updated_at
BEFORE UPDATE ON public.mind_maps
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- Create index for faster queries
CREATE INDEX idx_mind_maps_project_id ON public.mind_maps(project_id);