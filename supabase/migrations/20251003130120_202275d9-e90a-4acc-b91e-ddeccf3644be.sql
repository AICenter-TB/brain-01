-- Corrigir políticas RLS para message_block_members
-- Remover políticas existentes
DROP POLICY IF EXISTS "Users can manage members of their project blocks" ON message_block_members;
DROP POLICY IF EXISTS "Users can view members of their project blocks" ON message_block_members;

-- Criar políticas mais simples e funcionais
-- Permitir visualizar membros de blocos do próprio projeto
CREATE POLICY "Users can view block members"
ON message_block_members
FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM message_blocks mb
    JOIN projects p ON p.id = mb.project_id
    WHERE mb.id = message_block_members.block_id
    AND p.user_id = auth.uid()
  )
);

-- Permitir inserir membros em blocos do próprio projeto
CREATE POLICY "Users can add block members"
ON message_block_members
FOR INSERT
WITH CHECK (
  EXISTS (
    SELECT 1 FROM message_blocks mb
    JOIN projects p ON p.id = mb.project_id
    WHERE mb.id = message_block_members.block_id
    AND p.user_id = auth.uid()
  )
);

-- Permitir remover membros de blocos do próprio projeto
CREATE POLICY "Users can remove block members"
ON message_block_members
FOR DELETE
USING (
  EXISTS (
    SELECT 1 FROM message_blocks mb
    JOIN projects p ON p.id = mb.project_id
    WHERE mb.id = message_block_members.block_id
    AND p.user_id = auth.uid()
  )
);