-- Drop the old policy that only allows viewing own projects
DROP POLICY IF EXISTS "Users can view their own projects" ON public.projects;

-- Create new policy that allows viewing own projects OR projects where user has a role
CREATE POLICY "Users can view their projects or projects with role"
ON public.projects
FOR SELECT
USING (
  auth.uid() = user_id 
  OR 
  EXISTS (
    SELECT 1 FROM public.project_roles
    WHERE project_roles.project_id = projects.id
    AND project_roles.user_id = auth.uid()
  )
);