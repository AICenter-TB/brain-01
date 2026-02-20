
-- Create methodologies table (top level of hierarchy)
CREATE TABLE public.methodologies (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT,
  color TEXT DEFAULT '#6366f1',
  icon TEXT DEFAULT 'layers',
  order_index INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.methodologies ENABLE ROW LEVEL SECURITY;

-- RLS Policies (same pattern as stage_categories)
CREATE POLICY "Admins can manage methodologies"
  ON public.methodologies FOR ALL
  USING (has_role(auth.uid(), 'admin'::app_role))
  WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Anyone can view methodologies"
  ON public.methodologies FOR SELECT
  USING (true);

-- Add methodology_id FK to stage_categories (Deliverables)
ALTER TABLE public.stage_categories
  ADD COLUMN methodology_id UUID REFERENCES public.methodologies(id) ON DELETE SET NULL;

-- Trigger for updated_at
CREATE TRIGGER update_methodologies_updated_at
  BEFORE UPDATE ON public.methodologies
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();
