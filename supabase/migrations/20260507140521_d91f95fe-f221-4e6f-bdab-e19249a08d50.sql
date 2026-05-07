
-- Fix project_team_members: allow managers/owners from project_roles to manage members
DROP POLICY IF EXISTS "Users can manage team members of their projects" ON public.project_team_members;
DROP POLICY IF EXISTS "Admins can manage all team members" ON public.project_team_members;

CREATE POLICY "Team members management"
ON public.project_team_members
FOR ALL
USING (
  has_role(auth.uid(), 'admin'::app_role)
  OR can_manage_project_roles(auth.uid(), project_id)
  OR EXISTS (
    SELECT 1 FROM projects
    WHERE projects.id = project_team_members.project_id
    AND (projects.user_id = auth.uid() OR projects.pm_po_id = auth.uid())
  )
)
WITH CHECK (
  has_role(auth.uid(), 'admin'::app_role)
  OR can_manage_project_roles(auth.uid(), project_id)
  OR EXISTS (
    SELECT 1 FROM projects
    WHERE projects.id = project_team_members.project_id
    AND (projects.user_id = auth.uid() OR projects.pm_po_id = auth.uid())
  )
);

-- Fix project_roles: allow managers/owners to manage roles
DROP POLICY IF EXISTS "project_roles_insert" ON public.project_roles;
DROP POLICY IF EXISTS "project_roles_update" ON public.project_roles;
DROP POLICY IF EXISTS "project_roles_delete" ON public.project_roles;

CREATE POLICY "project_roles_insert"
ON public.project_roles FOR INSERT
WITH CHECK (
  has_role(auth.uid(), 'admin'::app_role)
  OR can_manage_project_roles(auth.uid(), project_id)
  OR EXISTS (
    SELECT 1 FROM projects
    WHERE projects.id = project_roles.project_id
    AND (projects.user_id = auth.uid() OR projects.pm_po_id = auth.uid())
  )
);

CREATE POLICY "project_roles_update"
ON public.project_roles FOR UPDATE
USING (
  has_role(auth.uid(), 'admin'::app_role)
  OR can_manage_project_roles(auth.uid(), project_id)
  OR EXISTS (
    SELECT 1 FROM projects
    WHERE projects.id = project_roles.project_id
    AND (projects.user_id = auth.uid() OR projects.pm_po_id = auth.uid())
  )
);

CREATE POLICY "project_roles_delete"
ON public.project_roles FOR DELETE
USING (
  has_role(auth.uid(), 'admin'::app_role)
  OR can_manage_project_roles(auth.uid(), project_id)
  OR EXISTS (
    SELECT 1 FROM projects
    WHERE projects.id = project_roles.project_id
    AND (projects.user_id = auth.uid() OR projects.pm_po_id = auth.uid())
  )
);
