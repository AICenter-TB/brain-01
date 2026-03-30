
-- Fix is_project_member to also check ACESSA_OUTROS_PROJETOS permission
-- This ensures users with "view all projects" permission can see project details (deliverables, tasks, stages, etc.)
CREATE OR REPLACE FUNCTION public.is_project_member(project_id_param uuid, user_id_param uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM projects 
    WHERE id = project_id_param 
    AND (
      user_id = user_id_param OR 
      pm_po_id = user_id_param
    )
  ) OR EXISTS (
    SELECT 1 FROM project_roles
    WHERE project_id = project_id_param 
    AND user_id = user_id_param
  ) OR EXISTS (
    SELECT 1 FROM project_team_members ptm
    JOIN profiles p ON p.email = ptm.email
    WHERE ptm.project_id = project_id_param
    AND p.id = user_id_param
  ) OR user_has_permission(user_id_param, 'ACESSA_OUTROS_PROJETOS'::text);
$$;
