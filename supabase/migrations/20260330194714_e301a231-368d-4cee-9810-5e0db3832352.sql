-- Fix permission evaluation: include user_permission_overrides in user_has_permission
-- OFF override must deny access even if role grants it
-- ON override must grant access even if role does not grant it
CREATE OR REPLACE FUNCTION public.user_has_permission(_user_id uuid, _permission_name text)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  permission_group_name text;
  override_enabled boolean;
  role_grants boolean;
BEGIN
  permission_group_name := CASE _permission_name
    WHEN 'CRIA_PROJETO' THEN 'create_project'
    WHEN 'EDITA_PROJETO' THEN 'edit_project'
    WHEN 'EXECUTA_ETAPAS' THEN 'task_execution'
    WHEN 'ACESSA_OUTROS_PROJETOS' THEN 'view_all_projects'
    WHEN 'ACESSA_PM_PO_DASHBOARD' THEN 'view_all_projects'
    WHEN 'ACESSA_MEUS_PROJETOS' THEN 'my_projects'
    WHEN 'ACESSA_BACKOFFICE' THEN 'backoffice'
    WHEN 'EXECUTA_BUSCAS_COMPLETAS' THEN 'backoffice'
    WHEN 'ACESSA_PAINEL_ADMINISTRATIVO' THEN 'admin'
    WHEN 'CRIA_EDITA_USUARIO' THEN 'admin'
    WHEN 'CRIA_EDITA_STAGES' THEN 'admin'
    WHEN 'CRIA_EDITA_STAGES_CATEGORY' THEN 'admin'
    WHEN 'CRIA_EDITA_AGENTES' THEN 'admin'
    ELSE NULL
  END;

  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    JOIN public.role_permissions rp ON rp.role = p.user_role
    JOIN public.system_permissions sp ON sp.id = rp.permission_id
    WHERE p.id = _user_id
      AND sp.name = _permission_name
  )
  INTO role_grants;

  IF permission_group_name IS NULL THEN
    RETURN role_grants;
  END IF;

  SELECT upo.enabled
  INTO override_enabled
  FROM public.user_permission_overrides upo
  WHERE upo.user_id = _user_id
    AND upo.permission_group = permission_group_name
  ORDER BY upo.updated_at DESC NULLS LAST
  LIMIT 1;

  IF override_enabled IS NOT NULL THEN
    RETURN override_enabled;
  END IF;

  RETURN role_grants;
END;
$$;