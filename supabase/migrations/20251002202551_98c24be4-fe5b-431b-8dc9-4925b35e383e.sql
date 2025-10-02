-- Create project_types table
CREATE TABLE IF NOT EXISTS public.project_types (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  description TEXT,
  is_default BOOLEAN NOT NULL DEFAULT false,
  user_id UUID,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS for project_types
ALTER TABLE public.project_types ENABLE ROW LEVEL SECURITY;

-- Create policies for project_types
CREATE POLICY "Users can view their own project types and default ones"
  ON public.project_types
  FOR SELECT
  USING ((user_id = auth.uid()) OR (is_default = true));

CREATE POLICY "Users can create their own project types"
  ON public.project_types
  FOR INSERT
  WITH CHECK ((user_id = auth.uid()) AND (is_default = false));

CREATE POLICY "Users can update their own project types"
  ON public.project_types
  FOR UPDATE
  USING ((user_id = auth.uid()) AND (is_default = false));

CREATE POLICY "Users can delete their own project types"
  ON public.project_types
  FOR DELETE
  USING ((user_id = auth.uid()) AND (is_default = false));

CREATE POLICY "Admins can manage all project types"
  ON public.project_types
  FOR ALL
  USING (has_role(auth.uid(), 'admin'::app_role));

-- Create sectors table
CREATE TABLE IF NOT EXISTS public.sectors (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  description TEXT,
  is_default BOOLEAN NOT NULL DEFAULT false,
  user_id UUID,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS for sectors
ALTER TABLE public.sectors ENABLE ROW LEVEL SECURITY;

-- Create policies for sectors
CREATE POLICY "Users can view their own sectors and default ones"
  ON public.sectors
  FOR SELECT
  USING ((user_id = auth.uid()) OR (is_default = true));

CREATE POLICY "Users can create their own sectors"
  ON public.sectors
  FOR INSERT
  WITH CHECK ((user_id = auth.uid()) AND (is_default = false));

CREATE POLICY "Users can update their own sectors"
  ON public.sectors
  FOR UPDATE
  USING ((user_id = auth.uid()) AND (is_default = false));

CREATE POLICY "Users can delete their own sectors"
  ON public.sectors
  FOR DELETE
  USING ((user_id = auth.uid()) AND (is_default = false));

CREATE POLICY "Admins can manage all sectors"
  ON public.sectors
  FOR ALL
  USING (has_role(auth.uid(), 'admin'::app_role));

-- Add triggers for updated_at
CREATE TRIGGER update_project_types_updated_at
  BEFORE UPDATE ON public.project_types
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_sectors_updated_at
  BEFORE UPDATE ON public.sectors
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

-- Insert default project types
INSERT INTO public.project_types (name, description, is_default) VALUES
  ('Digital Marketing', 'Digital marketing and online campaigns', true),
  ('Branding', 'Brand development and identity', true),
  ('Social Media', 'Social media management and strategy', true),
  ('Content Creation', 'Content creation and marketing', true),
  ('SEO/SEM', 'Search engine optimization and marketing', true),
  ('Product Launch', 'New product launch campaigns', true),
  ('Event Marketing', 'Event planning and marketing', true)
ON CONFLICT (name) DO NOTHING;

-- Insert default sectors
INSERT INTO public.sectors (name, description, is_default) VALUES
  ('Technology', 'Technology and software companies', true),
  ('Healthcare', 'Healthcare and medical services', true),
  ('Finance', 'Financial services and banking', true),
  ('Retail', 'Retail and e-commerce', true),
  ('Education', 'Education and training', true),
  ('Real Estate', 'Real estate and property', true),
  ('Food & Beverage', 'Food and beverage industry', true),
  ('Manufacturing', 'Manufacturing and production', true),
  ('Services', 'Professional and business services', true),
  ('Entertainment', 'Media and entertainment', true)
ON CONFLICT (name) DO NOTHING;