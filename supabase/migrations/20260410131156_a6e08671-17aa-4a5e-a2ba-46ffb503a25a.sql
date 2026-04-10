-- Drop the restrictive write policy
DROP POLICY IF EXISTS "Users can manage documents for their projects" ON public.agent_documents;

-- Recreate with is_project_member for broader access
CREATE POLICY "Users can manage documents for their projects"
ON public.agent_documents
FOR ALL
USING (
  has_role(auth.uid(), 'admin'::app_role)
  OR is_project_member(project_id, auth.uid())
)
WITH CHECK (
  has_role(auth.uid(), 'admin'::app_role)
  OR is_project_member(project_id, auth.uid())
);