CREATE OR REPLACE FUNCTION public.has_project_permission(user_id uuid, project_id uuid, permission_name text)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SECURITY DEFINER
 SET search_path TO 'public'
AS $$
  SELECT EXISTS (
    SELECT 1 
    FROM public.project_roles pr
    WHERE pr.user_id = $1 
    AND pr.project_id = $2
    AND (
      -- Check role-based permissions
      (pr.role = 'owner') OR
      (pr.role = 'manager' AND $3 IN ('view_project', 'edit_project', 'manage_team', 'invite_members', 'manage_stages', 'view_stages', 'comment_project')) OR
      (pr.role = 'member' AND $3 IN ('view_project', 'edit_project', 'view_stages', 'manage_stages', 'interact_agents', 'comment_project', 'manage_documents', 'edit_scope', 'request_stages', 'request_agents')) OR
      (pr.role = 'viewer' AND $3 IN ('view_project', 'view_stages')) OR
      (pr.role = 'guest' AND $3 IN ('view_project')) OR
      -- Check custom permissions
      (pr.custom_permissions ? $3)
    )
  ) OR
  -- Admins have all permissions
  has_role($1, 'admin'::app_role);
$$;