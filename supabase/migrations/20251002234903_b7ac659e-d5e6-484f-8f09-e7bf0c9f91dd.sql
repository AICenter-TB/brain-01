-- Políticas de storage para upload de ícones de agentes no bucket agent-documents

-- Permitir upload de ícones para admins e usuários AI Center
CREATE POLICY "Admins and AI Center can upload agent icons"
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'agent-documents' 
  AND (storage.foldername(name))[1] = 'agent-icons'
  AND (
    EXISTS (
      SELECT 1 FROM public.user_roles 
      WHERE user_id = auth.uid() 
      AND role = 'admin'
    )
    OR EXISTS (
      SELECT 1 FROM public.profiles 
      WHERE id = auth.uid() 
      AND user_type IN ('admin', 'ai_center')
    )
  )
);

-- Permitir atualização de ícones para admins e usuários AI Center
CREATE POLICY "Admins and AI Center can update agent icons"
ON storage.objects
FOR UPDATE
TO authenticated
USING (
  bucket_id = 'agent-documents' 
  AND (storage.foldername(name))[1] = 'agent-icons'
  AND (
    EXISTS (
      SELECT 1 FROM public.user_roles 
      WHERE user_id = auth.uid() 
      AND role = 'admin'
    )
    OR EXISTS (
      SELECT 1 FROM public.profiles 
      WHERE id = auth.uid() 
      AND user_type IN ('admin', 'ai_center')
    )
  )
);

-- Permitir deleção de ícones para admins e usuários AI Center
CREATE POLICY "Admins and AI Center can delete agent icons"
ON storage.objects
FOR DELETE
TO authenticated
USING (
  bucket_id = 'agent-documents' 
  AND (storage.foldername(name))[1] = 'agent-icons'
  AND (
    EXISTS (
      SELECT 1 FROM public.user_roles 
      WHERE user_id = auth.uid() 
      AND role = 'admin'
    )
    OR EXISTS (
      SELECT 1 FROM public.profiles 
      WHERE id = auth.uid() 
      AND user_type IN ('admin', 'ai_center')
    )
  )
);