-- Drop a política antiga de INSERT
DROP POLICY IF EXISTS "Allow insert for authenticated users" ON public.project_roles;

-- Criar nova política que permite:
-- 1. Inserir o próprio usuário
-- 2. Donos do projeto podem adicionar outros usuários
-- 3. Usuários com role 'owner' ou 'manager' podem adicionar outros usuários
CREATE POLICY "Users can insert project roles"
ON public.project_roles
FOR INSERT
WITH CHECK (
  auth.uid() = user_id
  OR
  EXISTS (
    SELECT 1 FROM public.projects
    WHERE projects.id = project_roles.project_id
    AND projects.user_id = auth.uid()
  )
  OR
  EXISTS (
    SELECT 1 FROM public.project_roles pr
    WHERE pr.project_id = project_roles.project_id
    AND pr.user_id = auth.uid()
    AND pr.role IN ('owner', 'manager')
  )
);