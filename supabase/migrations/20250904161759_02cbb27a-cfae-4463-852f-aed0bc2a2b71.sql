-- Criar política RLS específica para permitir que o service role insira agent_interactions
CREATE POLICY "Service role can insert agent interactions" 
ON public.agent_interactions 
FOR INSERT 
WITH CHECK (true);

-- Criar política RLS específica para permitir que o service role insira marketing_plannings
CREATE POLICY "Service role can insert plannings" 
ON public.marketing_plannings 
FOR INSERT 
WITH CHECK (true);

-- Criar política RLS específica para permitir que o service role insira marketing_contents
CREATE POLICY "Service role can insert contents" 
ON public.marketing_contents 
FOR INSERT 
WITH CHECK (true);