-- Drop existing restrictive policies
DROP POLICY IF EXISTS "Users can view their own notifications" ON message_notifications;
DROP POLICY IF EXISTS "Users can view their own document notifications" ON document_notifications;

-- Create new permissive policies for viewing notifications
-- All authenticated users can view all message notifications
CREATE POLICY "Authenticated users can view all message notifications"
ON message_notifications
FOR SELECT
TO authenticated
USING (true);

-- All authenticated users can view all document notifications
CREATE POLICY "Authenticated users can view all document notifications"
ON document_notifications
FOR SELECT
TO authenticated
USING (true);

-- Keep update policies as they are (users can only update their own)
-- Keep insert policies as they are (proper sender validation)