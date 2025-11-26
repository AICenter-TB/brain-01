-- Criar políticas RLS para o bucket agent-documents
-- Permitir que usuários autenticados façam upload de documentos
CREATE POLICY "Usuários autenticados podem fazer upload de documentos"
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'agent-documents'
  AND auth.uid() IS NOT NULL
);

-- Permitir que usuários visualizem documentos de projetos que têm acesso
CREATE POLICY "Usuários podem visualizar documentos de seus projetos"
ON storage.objects
FOR SELECT
TO authenticated
USING (
  bucket_id = 'agent-documents'
  AND (
    -- Usuário é o dono do projeto
    EXISTS (
      SELECT 1 FROM agent_documents ad
      JOIN projects p ON p.id = ad.project_id
      WHERE ad.metadata->>'file_path' = storage.objects.name
      AND p.user_id = auth.uid()
    )
    OR
    -- Usuário tem role no projeto
    EXISTS (
      SELECT 1 FROM agent_documents ad
      JOIN project_roles pr ON pr.project_id = ad.project_id
      WHERE ad.metadata->>'file_path' = storage.objects.name
      AND pr.user_id = auth.uid()
    )
  )
);

-- Permitir que usuários atualizem documentos de seus projetos
CREATE POLICY "Usuários podem atualizar documentos de seus projetos"
ON storage.objects
FOR UPDATE
TO authenticated
USING (
  bucket_id = 'agent-documents'
  AND (
    EXISTS (
      SELECT 1 FROM agent_documents ad
      JOIN projects p ON p.id = ad.project_id
      WHERE ad.metadata->>'file_path' = storage.objects.name
      AND p.user_id = auth.uid()
    )
    OR
    EXISTS (
      SELECT 1 FROM agent_documents ad
      JOIN project_roles pr ON pr.project_id = ad.project_id
      WHERE ad.metadata->>'file_path' = storage.objects.name
      AND pr.user_id = auth.uid()
    )
  )
);

-- Permitir que usuários deletem documentos de seus projetos
CREATE POLICY "Usuários podem deletar documentos de seus projetos"
ON storage.objects
FOR DELETE
TO authenticated
USING (
  bucket_id = 'agent-documents'
  AND (
    EXISTS (
      SELECT 1 FROM agent_documents ad
      JOIN projects p ON p.id = ad.project_id
      WHERE ad.metadata->>'file_path' = storage.objects.name
      AND p.user_id = auth.uid()
    )
    OR
    EXISTS (
      SELECT 1 FROM agent_documents ad
      JOIN project_roles pr ON pr.project_id = ad.project_id
      WHERE ad.metadata->>'file_path' = storage.objects.name
      AND pr.user_id = auth.uid()
    )
  )
);