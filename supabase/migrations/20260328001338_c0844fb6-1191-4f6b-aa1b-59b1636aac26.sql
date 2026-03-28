-- Update projects SELECT policy to also allow users with ACESSA_OUTROS_PROJETOS permission
DROP POLICY IF EXISTS "projects_select" ON public.projects;

CREATE POLICY "projects_select" ON public.projects
FOR SELECT USING (
  has_role(auth.uid(), 'admin'::app_role)
  OR (auth.uid() = user_id)
  OR (auth.uid() = pm_po_id)
  OR is_project_member(id, auth.uid())
  OR user_has_permission(auth.uid(), 'ACESSA_OUTROS_PROJETOS'::text)
);