-- Atualizar RLS policies para permitir PM/PO aprovar documentos em vez de admin

-- Drop existing policies
DROP POLICY IF EXISTS "Admins can manage stage completion requests" ON stage_completion_requests;

-- Allow project owners and project members to view stage completion requests
CREATE POLICY "Project members can view stage completion requests"
ON stage_completion_requests
FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM projects
    WHERE projects.id = stage_completion_requests.project_id
    AND projects.user_id = auth.uid()
  )
  OR EXISTS (
    SELECT 1 FROM project_roles
    WHERE project_roles.project_id = stage_completion_requests.project_id
    AND project_roles.user_id = auth.uid()
    AND project_roles.role IN ('owner', 'manager')
  )
);

-- Allow project owners and managers to update stage completion requests (approve/reject)
CREATE POLICY "Project owners and managers can approve/reject requests"
ON stage_completion_requests
FOR UPDATE
USING (
  EXISTS (
    SELECT 1 FROM projects
    WHERE projects.id = stage_completion_requests.project_id
    AND projects.user_id = auth.uid()
  )
  OR EXISTS (
    SELECT 1 FROM project_roles
    WHERE project_roles.project_id = stage_completion_requests.project_id
    AND project_roles.user_id = auth.uid()
    AND project_roles.role IN ('owner', 'manager')
  )
);

-- Allow agents to create stage completion requests
CREATE POLICY "Agents can create stage completion requests"
ON stage_completion_requests
FOR INSERT
WITH CHECK (
  EXISTS (
    SELECT 1 FROM projects
    WHERE projects.id = stage_completion_requests.project_id
  )
);