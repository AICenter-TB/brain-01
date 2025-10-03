-- Corrigir recursão infinita nas políticas RLS de message_block_members
-- A política de SELECT em message_block_members NÃO pode usar is_block_member()
-- pois isso cria recursão quando is_block_member() consulta message_block_members

-- Recriar política de SELECT em message_block_members SEM recursão
DROP POLICY IF EXISTS "Users can view members of blocks they are in" ON public.message_block_members;

CREATE POLICY "Users can view members of blocks they are in"
ON public.message_block_members
FOR SELECT
USING (
  -- Usuário pode ver se é o próprio membro
  auth.uid() = user_id
  OR
  -- Ou se é dono do projeto
  EXISTS (
    SELECT 1 FROM public.message_blocks mb
    JOIN public.projects p ON p.id = mb.project_id
    WHERE mb.id = message_block_members.block_id
    AND p.user_id = auth.uid()
  )
  OR
  -- Ou se é admin
  has_role(auth.uid(), 'admin')
);

-- Garantir que a política de UPDATE também não cause recursão
DROP POLICY IF EXISTS "Users can update their own position" ON public.message_block_members;

CREATE POLICY "Users can update their own position"
ON public.message_block_members
FOR UPDATE
USING (
  auth.uid() = user_id
  OR
  EXISTS (
    SELECT 1 FROM public.message_blocks mb
    JOIN public.projects p ON p.id = mb.project_id
    WHERE mb.id = message_block_members.block_id
    AND p.user_id = auth.uid()
  )
  OR
  has_role(auth.uid(), 'admin')
);