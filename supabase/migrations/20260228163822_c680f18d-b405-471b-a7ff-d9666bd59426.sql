
-- Fix: A política de INSERT em projects usa user_type (obsoleto) em vez de user_role.
-- Isso bloqueia usuários com user_type='agent_user' de criarem projetos.
-- Corrigir para usar o sistema de permissões baseado em user_role (user_has_permission).

DROP POLICY IF EXISTS "projects_insert" ON public.projects;

CREATE POLICY "projects_insert"
ON public.projects
FOR INSERT
TO public
WITH CHECK (
  auth.uid() = user_id
  AND (
    has_role(auth.uid(), 'admin'::app_role)
    OR user_has_permission(auth.uid(), 'CRIA_PROJETO')
  )
);
