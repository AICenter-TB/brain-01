-- Primeiro, remover políticas conflitantes de INSERT no bucket agent-documents
DROP POLICY IF EXISTS "Users can upload documents for their projects" ON storage.objects;
DROP POLICY IF EXISTS "Usuários autenticados podem fazer upload de documentos" ON storage.objects;

-- Criar política mais simples: qualquer usuário autenticado pode fazer upload no bucket agent-documents
CREATE POLICY "Authenticated users can upload to agent-documents"
ON storage.objects FOR INSERT
WITH CHECK (
  bucket_id = 'agent-documents' 
  AND auth.uid() IS NOT NULL
);

-- Também ajustar DELETE e UPDATE para serem mais permissivos
DROP POLICY IF EXISTS "Users can delete their project documents" ON storage.objects;
DROP POLICY IF EXISTS "Usuários podem deletar documentos de seus projetos" ON storage.objects;

CREATE POLICY "Authenticated users can delete agent-documents"
ON storage.objects FOR DELETE
USING (
  bucket_id = 'agent-documents' 
  AND auth.uid() IS NOT NULL
);

DROP POLICY IF EXISTS "Users can update their project documents" ON storage.objects;
DROP POLICY IF EXISTS "Usuários podem atualizar documentos de seus projetos" ON storage.objects;

CREATE POLICY "Authenticated users can update agent-documents"
ON storage.objects FOR UPDATE
USING (
  bucket_id = 'agent-documents' 
  AND auth.uid() IS NOT NULL
);