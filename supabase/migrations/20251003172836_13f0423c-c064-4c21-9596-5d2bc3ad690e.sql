-- Limpar e recriar todas as políticas da tabela clients de forma consistente
DROP POLICY IF EXISTS "Admins can manage clients" ON public.clients;
DROP POLICY IF EXISTS "Admins can select clients" ON public.clients;
DROP POLICY IF EXISTS "Admins can insert clients" ON public.clients;
DROP POLICY IF EXISTS "Admins can update clients" ON public.clients;
DROP POLICY IF EXISTS "Admins can delete clients" ON public.clients;
DROP POLICY IF EXISTS "Everyone can view clients" ON public.clients;

-- Criar política única para admins com todos os comandos
CREATE POLICY "Admins have full access to clients"
ON public.clients
FOR ALL
USING (
  has_role(auth.uid(), 'admin'::app_role)
)
WITH CHECK (
  has_role(auth.uid(), 'admin'::app_role)
);

-- Política de visualização para todos
CREATE POLICY "Everyone can view clients"
ON public.clients
FOR SELECT
USING (true);