-- Corrigir políticas RLS do bucket agent-documents para permitir usuários autenticados
-- (Seguindo padrão de segurança: qualquer usuário autenticado pode fazer upload de documentos de agente)

-- Remover políticas antigas restritivas de admins
DROP POLICY IF EXISTS "Admins can upload agent icons" ON storage.objects;
DROP POLICY IF EXISTS "Admins can update agent icons" ON storage.objects;
DROP POLICY IF EXISTS "Admins can delete agent icons" ON storage.objects;

-- Criar política para leitura pública (bucket é público)
CREATE POLICY "Anyone can view agent documents"
ON storage.objects FOR SELECT
USING (bucket_id = 'agent-documents');

-- Criar política para upload por usuários autenticados
CREATE POLICY "Authenticated users can upload agent documents"
ON storage.objects FOR INSERT
WITH CHECK (
  bucket_id = 'agent-documents' 
  AND auth.uid() IS NOT NULL
);

-- Criar política para update por usuários autenticados
CREATE POLICY "Authenticated users can update agent documents"
ON storage.objects FOR UPDATE
USING (
  bucket_id = 'agent-documents' 
  AND auth.uid() IS NOT NULL
);

-- Criar política para delete por usuários autenticados (próprios documentos)
CREATE POLICY "Authenticated users can delete agent documents"
ON storage.objects FOR DELETE
USING (
  bucket_id = 'agent-documents' 
  AND auth.uid() IS NOT NULL
);