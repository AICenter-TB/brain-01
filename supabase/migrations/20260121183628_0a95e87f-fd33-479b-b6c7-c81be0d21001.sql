-- Fix stage_categories RLS policies to be PERMISSIVE
DROP POLICY IF EXISTS "Users can view stage categories" ON public.stage_categories;
CREATE POLICY "Users can view stage categories"
ON public.stage_categories
FOR SELECT
TO authenticated, anon
USING (true);

-- Fix stages RLS policies
DROP POLICY IF EXISTS "Users can view stages" ON public.stages;
CREATE POLICY "Users can view stages"
ON public.stages
FOR SELECT
TO authenticated, anon
USING (true);

-- Fix profiles RLS for directory viewing
DROP POLICY IF EXISTS "Authenticated can view profiles directory" ON public.profiles;
CREATE POLICY "Authenticated can view profiles directory"
ON public.profiles
FOR SELECT
TO authenticated
USING (true);

DROP POLICY IF EXISTS "Users can search profiles for collaboration" ON public.profiles;