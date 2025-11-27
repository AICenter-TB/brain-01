-- R7: Adicionar políticas RLS para Agent User visualizar projetos como read-only

-- Atualizar política para permitir que agent_user veja todos os projetos
DROP POLICY IF EXISTS "Agent users can view all projects" ON public.projects;

CREATE POLICY "Agent users can view all projects"
ON public.projects
FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.profiles
    WHERE profiles.id = auth.uid()
    AND profiles.user_type = 'agent_user'
  )
);

-- Garantir que Agent User não pode criar projetos
DROP POLICY IF EXISTS "Users can create their own projects" ON public.projects;

CREATE POLICY "Only admin, PM and AI Center can create projects"
ON public.projects
FOR INSERT
TO authenticated
WITH CHECK (
  auth.uid() = user_id 
  AND EXISTS (
    SELECT 1 FROM public.profiles
    WHERE profiles.id = auth.uid()
    AND profiles.user_type IN ('admin', 'project_manager', 'ai_center')
  )
);

-- Garantir que apenas o dono pode editar/deletar seu projeto
DROP POLICY IF EXISTS "Users can update their own projects" ON public.projects;
DROP POLICY IF EXISTS "Users can delete their own projects" ON public.projects;

CREATE POLICY "Only project owner can update their project"
ON public.projects
FOR UPDATE
TO authenticated
USING (auth.uid() = user_id);

CREATE POLICY "Only project owner can delete their project"
ON public.projects
FOR DELETE
TO authenticated
USING (auth.uid() = user_id);