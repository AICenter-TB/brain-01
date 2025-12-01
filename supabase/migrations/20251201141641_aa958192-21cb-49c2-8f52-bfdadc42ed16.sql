-- Adicionar política de DELETE para admins na tabela profiles
CREATE POLICY "Admins can delete profiles"
ON public.profiles
FOR DELETE
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_roles.user_id = auth.uid()
    AND user_roles.role = 'admin'::app_role
  )
);

-- Garantir que user_roles sejam deletados quando o usuário for deletado
-- (já existe CASCADE na FK, mas vamos garantir)
COMMENT ON POLICY "Admins can delete profiles" ON public.profiles IS 
'Permite que administradores deletem perfis de usuários';