-- Create policy to allow project managers and admins to view all projects
CREATE POLICY "Project managers can view all projects"
ON public.projects
FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM public.profiles
    WHERE profiles.id = auth.uid()
    AND profiles.user_type IN ('project_manager', 'admin')
  )
  OR has_role(auth.uid(), 'admin'::app_role)
);