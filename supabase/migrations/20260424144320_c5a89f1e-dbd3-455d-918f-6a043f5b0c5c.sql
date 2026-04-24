-- Bucket privado para arquivos de referência usados na geração de slides via Moda.
-- Cada usuário só acessa seus próprios arquivos (escopo por user_id na primeira pasta).
INSERT INTO storage.buckets (id, name, public)
VALUES ('moda-uploads', 'moda-uploads', false)
ON CONFLICT (id) DO NOTHING;

-- SELECT: usuário só vê seus próprios arquivos
CREATE POLICY "Users can view own moda upload files"
ON storage.objects FOR SELECT
TO authenticated
USING (
  bucket_id = 'moda-uploads'
  AND auth.uid()::text = (storage.foldername(name))[1]
);

-- INSERT: usuário só pode subir na sua própria pasta
CREATE POLICY "Users can upload own moda files"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'moda-uploads'
  AND auth.uid()::text = (storage.foldername(name))[1]
);

-- UPDATE: usuário só altera seus próprios arquivos
CREATE POLICY "Users can update own moda files"
ON storage.objects FOR UPDATE
TO authenticated
USING (
  bucket_id = 'moda-uploads'
  AND auth.uid()::text = (storage.foldername(name))[1]
);

-- DELETE: usuário só exclui seus próprios arquivos
CREATE POLICY "Users can delete own moda files"
ON storage.objects FOR DELETE
TO authenticated
USING (
  bucket_id = 'moda-uploads'
  AND auth.uid()::text = (storage.foldername(name))[1]
);