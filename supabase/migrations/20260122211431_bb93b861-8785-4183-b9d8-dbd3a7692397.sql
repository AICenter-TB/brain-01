-- Corrigir políticas de storage para agent-documents
-- Primeiro remover políticas existentes que podem estar conflitando
DO $$
DECLARE
  pol_name text;
BEGIN
  -- Listar e remover todas as políticas existentes para o bucket agent-documents
  FOR pol_name IN 
    SELECT policyname FROM pg_policies 
    WHERE schemaname = 'storage' 
    AND tablename = 'objects'
    AND policyname LIKE '%agent%'
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON storage.objects', pol_name);
  END LOOP;
END $$;

-- Criar políticas permissivas para o bucket agent-documents
-- Leitura pública
CREATE POLICY "agent_documents_public_read_v2" 
ON storage.objects FOR SELECT 
USING (bucket_id = 'agent-documents');

-- Upload por usuários autenticados
CREATE POLICY "agent_documents_auth_insert_v2" 
ON storage.objects FOR INSERT 
TO authenticated
WITH CHECK (bucket_id = 'agent-documents');

-- Atualização por usuários autenticados
CREATE POLICY "agent_documents_auth_update_v2" 
ON storage.objects FOR UPDATE 
TO authenticated
USING (bucket_id = 'agent-documents');

-- Exclusão por usuários autenticados
CREATE POLICY "agent_documents_auth_delete_v2" 
ON storage.objects FOR DELETE 
TO authenticated
USING (bucket_id = 'agent-documents');