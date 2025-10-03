-- Corrigir políticas RLS para permitir que admins criem clientes
-- A política ALL precisa ter WITH CHECK para INSERT funcionar corretamente

DROP POLICY IF EXISTS "Admins can manage clients" ON public.clients;

-- Política para SELECT
CREATE POLICY "Admins can select clients"
ON public.clients
FOR SELECT
USING (has_role(auth.uid(), 'admin'::app_role));

-- Política para INSERT com WITH CHECK
CREATE POLICY "Admins can insert clients"
ON public.clients
FOR INSERT
WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

-- Política para UPDATE
CREATE POLICY "Admins can update clients"
ON public.clients
FOR UPDATE
USING (has_role(auth.uid(), 'admin'::app_role))
WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

-- Política para DELETE
CREATE POLICY "Admins can delete clients"
ON public.clients
FOR DELETE
USING (has_role(auth.uid(), 'admin'::app_role));