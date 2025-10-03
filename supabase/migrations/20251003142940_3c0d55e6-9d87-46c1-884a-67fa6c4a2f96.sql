-- Permitir que todos os usuários autenticados vejam fotos de perfil de outros usuários
-- Isso é necessário para exibir avatares em conversas e colaborações

-- Atualizar política de SELECT para permitir visualização de fotos de perfil
DROP POLICY IF EXISTS "Users can search profiles for collaboration" ON public.profiles;

CREATE POLICY "Users can search profiles for collaboration"
ON public.profiles
FOR SELECT
USING (
  auth.uid() IS NOT NULL
  AND (display_name IS NOT NULL OR email IS NOT NULL OR foto_perfil IS NOT NULL)
);