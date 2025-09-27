-- Create stage_categories table if it doesn't exist
CREATE TABLE IF NOT EXISTS public.stage_categories (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT,
  color TEXT DEFAULT '#6366f1',
  icon TEXT DEFAULT 'layers',
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Create stages table if it doesn't exist  
CREATE TABLE IF NOT EXISTS public.stages (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT,
  category_id UUID REFERENCES public.stage_categories(id) ON DELETE CASCADE,
  order_index INTEGER DEFAULT 0,
  estimated_duration TEXT,
  required_agents TEXT[] DEFAULT '{}',
  deliverables TEXT[],
  status TEXT NOT NULL DEFAULT 'active',
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.stage_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stages ENABLE ROW LEVEL SECURITY;

-- RLS policies for stage_categories
CREATE POLICY "AI Center users can manage stage categories" 
ON public.stage_categories 
FOR ALL 
USING (
  EXISTS (
    SELECT 1 FROM public.profiles 
    WHERE id = auth.uid() AND user_type = 'ai_center'
  ) OR
  has_role(auth.uid(), 'admin'::app_role)
);

CREATE POLICY "Users can view stage categories" 
ON public.stage_categories 
FOR SELECT 
USING (true);

-- RLS policies for stages
CREATE POLICY "AI Center users can manage stages" 
ON public.stages 
FOR ALL 
USING (
  EXISTS (
    SELECT 1 FROM public.profiles 
    WHERE id = auth.uid() AND user_type = 'ai_center'
  ) OR
  has_role(auth.uid(), 'admin'::app_role)
);

CREATE POLICY "Users can view stages" 
ON public.stages 
FOR SELECT 
USING (true);

-- Update agents table to allow AI Center users to manage
CREATE POLICY "AI Center users can manage agents" 
ON public.agents 
FOR ALL 
USING (
  EXISTS (
    SELECT 1 FROM public.profiles 
    WHERE id = auth.uid() AND user_type = 'ai_center'
  ) OR
  has_role(auth.uid(), 'admin'::app_role)
);

-- Create triggers for updated_at
CREATE TRIGGER update_stage_categories_updated_at
  BEFORE UPDATE ON public.stage_categories
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_stages_updated_at
  BEFORE UPDATE ON public.stages
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();