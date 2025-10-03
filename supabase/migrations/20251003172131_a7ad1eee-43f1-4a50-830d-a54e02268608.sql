-- Adicionar política alternativa para garantir que admins possam inserir clientes
-- Usando verificação direta na tabela user_roles

DROP POLICY IF EXISTS "Admins can insert clients" ON public.clients;

CREATE POLICY "Admins can insert clients"
ON public.clients
FOR INSERT
WITH CHECK (
  EXISTS (
    SELECT 1 FROM user_roles
    WHERE user_id = auth.uid()
    AND role = 'admin'::app_role
  )
);