-- Criar política para permitir que membros de blocos criem notificações
CREATE POLICY "Block members can create notifications"
ON public.message_notifications
FOR INSERT
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.message_block_members
    WHERE message_block_members.block_id = message_notifications.block_id
    AND message_block_members.user_id = auth.uid()
  )
);