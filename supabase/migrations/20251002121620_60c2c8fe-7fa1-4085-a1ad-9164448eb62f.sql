-- Allow project owners to approve/reject stage completion requests for their projects
CREATE POLICY "Project owners can update completion requests"
ON stage_completion_requests
FOR UPDATE
USING (
  EXISTS (
    SELECT 1
    FROM projects
    WHERE projects.id = stage_completion_requests.project_id
    AND projects.user_id = auth.uid()
  )
);