-- Corrigir políticas RLS da tabela agent_interactions para permitir acesso da service role

-- Primeiro, vamos verificar se há uma política específica para service role
-- Se não houver, vamos criar uma que permita acesso completo à service role

-- Criar política específica para service role acessar todas as interações
CREATE POLICY "Service role can access all agent interactions" 
ON public.agent_interactions 
FOR ALL 
USING (true)
WITH CHECK (true);

-- Também vamos garantir que há uma política para inserção via service role
-- (que já existe, mas vamos confirmar que está correta)
DROP POLICY IF EXISTS "Service role can insert agent interactions" ON public.agent_interactions;

CREATE POLICY "Service role can insert agent interactions" 
ON public.agent_interactions 
FOR INSERT 
WITH CHECK (true);