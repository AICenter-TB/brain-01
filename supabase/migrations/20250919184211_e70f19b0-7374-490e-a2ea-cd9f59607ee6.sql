-- Fix infinite recursion in project_roles policies
-- First drop the problematic policies
DROP POLICY IF EXISTS "Project owners and managers can manage project roles" ON public.project_roles;
DROP POLICY IF EXISTS "Users can view project roles they're part of" ON public.project_roles;

-- Create a security definer function to get user's project role without recursion
CREATE OR REPLACE FUNCTION public.get_user_project_role_safe(user_id uuid, project_id uuid)
RETURNS project_role_enum
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role 
  FROM public.project_roles 
  WHERE project_roles.user_id = $1 AND project_roles.project_id = $2
  LIMIT 1;
$$;

-- Create a security definer function to check if user can manage project roles
CREATE OR REPLACE FUNCTION public.can_manage_project_roles(user_id uuid, project_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 
    FROM public.project_roles pr
    WHERE pr.user_id = $1 
    AND pr.project_id = $2
    AND pr.role IN ('owner', 'manager')
  );
$$;

-- Recreate policies using security definer functions
CREATE POLICY "Project owners and managers can manage project roles" 
ON public.project_roles 
FOR ALL 
USING (
  can_manage_project_roles(auth.uid(), project_id) OR 
  has_role(auth.uid(), 'admin'::app_role)
);

CREATE POLICY "Users can view project roles they're part of" 
ON public.project_roles 
FOR SELECT 
USING (
  user_id = auth.uid() OR 
  can_manage_project_roles(auth.uid(), project_id) OR 
  has_role(auth.uid(), 'admin'::app_role)
);