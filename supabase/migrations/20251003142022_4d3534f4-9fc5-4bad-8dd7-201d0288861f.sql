-- Criar função SECURITY DEFINER para verificar se usuário é membro de um bloco
-- Isso evita recursão nas políticas RLS

CREATE OR REPLACE FUNCTION public.is_block_member(_user_id uuid, _block_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.message_block_members
    WHERE block_id = _block_id
    AND user_id = _user_id
  )
$$;

-- Recriar políticas usando a função SECURITY DEFINER

-- message_blocks
DROP POLICY IF EXISTS "Users can view blocks they are members of" ON public.message_blocks;

CREATE POLICY "Users can view blocks they are members of"
ON public.message_blocks
FOR SELECT
USING (
  public.is_block_member(auth.uid(), id)
  OR EXISTS (
    SELECT 1 FROM public.projects
    WHERE projects.id = message_blocks.project_id
    AND projects.user_id = auth.uid()
  )
  OR has_role(auth.uid(), 'admin')
);

-- message_block_members
DROP POLICY IF EXISTS "Users can view members of blocks they are in" ON public.message_block_members;

CREATE POLICY "Users can view members of blocks they are in"
ON public.message_block_members
FOR SELECT
USING (
  public.is_block_member(auth.uid(), block_id)
  OR EXISTS (
    SELECT 1 FROM public.message_blocks mb
    JOIN public.projects p ON p.id = mb.project_id
    WHERE mb.id = message_block_members.block_id
    AND p.user_id = auth.uid()
  )
  OR has_role(auth.uid(), 'admin')
);