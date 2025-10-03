-- Adicionar campo foto_perfil na tabela profiles para armazenar imagens em base64
ALTER TABLE public.profiles 
ADD COLUMN foto_perfil text;