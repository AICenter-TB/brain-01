-- Drop old restrictive policies
DROP POLICY IF EXISTS "projects_select" ON public.projects;
DROP POLICY IF EXISTS "projects_insert" ON public.projects;
DROP POLICY IF EXISTS "projects_update" ON public.projects;
DROP POLICY IF EXISTS "projects_delete" ON public.projects;

-- Create new SELECT policy: admins see all, users see their own + projects with roles
CREATE POLICY "projects_select" 
ON public.projects 
FOR SELECT 
USING (
  has_role(auth.uid(), 'admin'::app_role) 
  OR auth.uid() = user_id
  OR EXISTS (
    SELECT 1 
    FROM public.project_roles 
    WHERE project_roles.project_id = projects.id 
    AND project_roles.user_id = auth.uid()
  )
);

-- Create new INSERT policy: only admins and project managers can create
CREATE POLICY "projects_insert" 
ON public.projects 
FOR INSERT 
WITH CHECK (
  auth.uid() = user_id 
  AND (
    has_role(auth.uid(), 'admin'::app_role)
    OR EXISTS (
      SELECT 1 FROM public.profiles 
      WHERE id = auth.uid() 
      AND user_type IN ('admin', 'project_manager')
    )
  )
);

-- Create new UPDATE policy: admins can update all, owners can update their own
CREATE POLICY "projects_update" 
ON public.projects 
FOR UPDATE 
USING (
  has_role(auth.uid(), 'admin'::app_role) 
  OR auth.uid() = user_id
);

-- Create new DELETE policy: admins can delete all, owners can delete their own
CREATE POLICY "projects_delete" 
ON public.projects 
FOR DELETE 
USING (
  has_role(auth.uid(), 'admin'::app_role) 
  OR auth.uid() = user_id
);