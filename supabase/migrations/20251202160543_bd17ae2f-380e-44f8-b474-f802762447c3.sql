-- Drop existing policies
DROP POLICY IF EXISTS "Usuários podem gerenciar documentos de seus projetos" ON public.project_uploaded_documents;
DROP POLICY IF EXISTS "Admins can manage all uploaded documents" ON public.project_uploaded_documents;

-- Create updated policies that include PM/PO and project members
CREATE POLICY "Admins can manage all uploaded documents" 
ON public.project_uploaded_documents 
FOR ALL 
USING (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Project members can manage uploaded documents" 
ON public.project_uploaded_documents 
FOR ALL 
USING (
  has_role(auth.uid(), 'admin'::app_role) 
  OR is_project_member(project_id, auth.uid())
)
WITH CHECK (
  has_role(auth.uid(), 'admin'::app_role) 
  OR is_project_member(project_id, auth.uid())
);