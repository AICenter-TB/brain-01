-- Create RLS policy to allow users to search profiles for collaboration
CREATE POLICY "Users can search profiles for collaboration" 
ON public.profiles 
FOR SELECT 
TO authenticated
USING (display_name IS NOT NULL AND email IS NOT NULL);