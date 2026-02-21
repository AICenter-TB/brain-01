
-- Add icon_url column to methodologies table
ALTER TABLE public.methodologies ADD COLUMN icon_url text DEFAULT NULL;

-- Add icon_url column to stage_categories table
ALTER TABLE public.stage_categories ADD COLUMN icon_url text DEFAULT NULL;
