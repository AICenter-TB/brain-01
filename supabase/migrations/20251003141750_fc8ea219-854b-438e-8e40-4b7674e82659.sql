-- Atualizar políticas RLS para message_blocks e message_block_members

-- message_blocks: apenas donos do projeto ou admins podem criar blocos
DROP POLICY IF EXISTS "Users can manage blocks of their projects" ON public.message_blocks;
DROP POLICY IF EXISTS "Users can view blocks of their projects" ON public.message_blocks;

-- Política para visualizar blocos: usuários veem apenas blocos onde são membros
CREATE POLICY "Users can view blocks they are members of"
ON public.message_blocks
FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM public.message_block_members
    WHERE message_block_members.block_id = message_blocks.id
    AND message_block_members.user_id = auth.uid()
  )
  OR EXISTS (
    SELECT 1 FROM public.projects
    WHERE projects.id = message_blocks.project_id
    AND projects.user_id = auth.uid()
  )
  OR has_role(auth.uid(), 'admin')
);

-- Política para criar blocos: apenas donos do projeto ou admins
CREATE POLICY "Only project owners and admins can create blocks"
ON public.message_blocks
FOR INSERT
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.projects
    WHERE projects.id = message_blocks.project_id
    AND projects.user_id = auth.uid()
  )
  OR has_role(auth.uid(), 'admin')
);

-- Política para atualizar blocos: apenas donos do projeto ou admins
CREATE POLICY "Only project owners and admins can update blocks"
ON public.message_blocks
FOR UPDATE
USING (
  EXISTS (
    SELECT 1 FROM public.projects
    WHERE projects.id = message_blocks.project_id
    AND projects.user_id = auth.uid()
  )
  OR has_role(auth.uid(), 'admin')
);

-- Política para deletar blocos: apenas donos do projeto ou admins
CREATE POLICY "Only project owners and admins can delete blocks"
ON public.message_blocks
FOR DELETE
USING (
  EXISTS (
    SELECT 1 FROM public.projects
    WHERE projects.id = message_blocks.project_id
    AND projects.user_id = auth.uid()
  )
  OR has_role(auth.uid(), 'admin')
);

-- message_block_members: apenas donos do projeto ou admins podem adicionar/remover membros
DROP POLICY IF EXISTS "Users can add block members" ON public.message_block_members;
DROP POLICY IF EXISTS "Users can remove block members" ON public.message_block_members;
DROP POLICY IF EXISTS "Users can update block member positions" ON public.message_block_members;
DROP POLICY IF EXISTS "Users can view block members" ON public.message_block_members;

-- Visualizar membros: todos podem ver membros dos blocos onde estão
CREATE POLICY "Users can view members of blocks they are in"
ON public.message_block_members
FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM public.message_blocks mb
    JOIN public.message_block_members mbm ON mbm.block_id = mb.id
    WHERE mb.id = message_block_members.block_id
    AND mbm.user_id = auth.uid()
  )
  OR EXISTS (
    SELECT 1 FROM public.message_blocks mb
    JOIN public.projects p ON p.id = mb.project_id
    WHERE mb.id = message_block_members.block_id
    AND p.user_id = auth.uid()
  )
  OR has_role(auth.uid(), 'admin')
);

-- Adicionar membros: apenas donos do projeto ou admins
CREATE POLICY "Only project owners and admins can add members"
ON public.message_block_members
FOR INSERT
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.message_blocks mb
    JOIN public.projects p ON p.id = mb.project_id
    WHERE mb.id = message_block_members.block_id
    AND p.user_id = auth.uid()
  )
  OR has_role(auth.uid(), 'admin')
);

-- Remover membros: apenas donos do projeto ou admins
CREATE POLICY "Only project owners and admins can remove members"
ON public.message_block_members
FOR DELETE
USING (
  EXISTS (
    SELECT 1 FROM public.message_blocks mb
    JOIN public.projects p ON p.id = mb.project_id
    WHERE mb.id = message_block_members.block_id
    AND p.user_id = auth.uid()
  )
  OR has_role(auth.uid(), 'admin')
);

-- Atualizar posições: todos podem atualizar suas próprias posições
CREATE POLICY "Users can update their own position"
ON public.message_block_members
FOR UPDATE
USING (
  auth.uid() = user_id
  OR EXISTS (
    SELECT 1 FROM public.message_blocks mb
    JOIN public.projects p ON p.id = mb.project_id
    WHERE mb.id = message_block_members.block_id
    AND p.user_id = auth.uid()
  )
  OR has_role(auth.uid(), 'admin')
);