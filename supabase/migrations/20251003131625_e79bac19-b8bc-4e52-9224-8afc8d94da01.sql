-- Add UPDATE policy for message_block_members to allow position updates
CREATE POLICY "Users can update block member positions"
ON public.message_block_members
FOR UPDATE
USING (
  EXISTS (
    SELECT 1
    FROM message_blocks mb
    JOIN projects p ON p.id = mb.project_id
    WHERE mb.id = message_block_members.block_id
    AND p.user_id = auth.uid()
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1
    FROM message_blocks mb
    JOIN projects p ON p.id = mb.project_id
    WHERE mb.id = message_block_members.block_id
    AND p.user_id = auth.uid()
  )
);