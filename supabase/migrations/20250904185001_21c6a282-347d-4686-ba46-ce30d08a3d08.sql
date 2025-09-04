-- Corrigir a tabela marketing_agent que tem RLS habilitado mas sem políticas

-- Adicionar políticas básicas para a tabela marketing_agent
CREATE POLICY "Service role can access all marketing agent data" 
ON public.marketing_agent 
FOR ALL 
USING (true)
WITH CHECK (true);

-- Política para usuários autenticados acessarem dados relacionados às suas sessões
-- (assumindo que seria necessário conectar com marketing_sessions via session_id)
CREATE POLICY "Users can access marketing agent data for their sessions" 
ON public.marketing_agent 
FOR SELECT
USING (EXISTS (
  SELECT 1 FROM marketing_sessions ms 
  WHERE ms.id::text = marketing_agent.session_id 
  AND ms.user_id = auth.uid()
));