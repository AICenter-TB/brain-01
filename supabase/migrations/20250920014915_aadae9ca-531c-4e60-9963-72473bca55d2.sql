-- Fix project_roles RLS policies
DROP POLICY IF EXISTS "Admins can manage all project roles" ON public.project_roles;
DROP POLICY IF EXISTS "Project owners and managers can manage project roles" ON public.project_roles;
DROP POLICY IF EXISTS "Users can view project roles they're part of" ON public.project_roles;

-- Create simpler policies that allow the project creator to insert their own role
CREATE POLICY "Users can insert their own project role as owner"
ON public.project_roles
FOR INSERT
WITH CHECK (
  auth.uid() = user_id AND role = 'owner'
);

CREATE POLICY "Admins and project managers can manage project roles"
ON public.project_roles
FOR ALL
USING (
  has_role(auth.uid(), 'admin'::app_role) OR
  EXISTS (
    SELECT 1 FROM public.project_roles pr
    WHERE pr.project_id = project_roles.project_id
    AND pr.user_id = auth.uid()
    AND pr.role IN ('owner', 'manager')
  )
);

CREATE POLICY "Users can view project roles they have access to"
ON public.project_roles
FOR SELECT
USING (
  auth.uid() = user_id OR
  has_role(auth.uid(), 'admin'::app_role) OR
  EXISTS (
    SELECT 1 FROM public.project_roles pr
    WHERE pr.project_id = project_roles.project_id
    AND pr.user_id = auth.uid()
  )
);