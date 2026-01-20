-- Re-habilitar RLS na tabela sessoes_opacas
ALTER TABLE public.sessoes_opacas ENABLE ROW LEVEL SECURITY;

-- Criar política que permite acesso total ao service_role
-- O service_role já deveria bypassar RLS por padrão, mas vamos garantir
CREATE POLICY "Service role full access" 
ON public.sessoes_opacas 
FOR ALL 
TO service_role
USING (true)
WITH CHECK (true);

-- Política para o próprio usuário ver suas sessões (se necessário)
CREATE POLICY "Users can view own sessions" 
ON public.sessoes_opacas 
FOR SELECT 
TO authenticated
USING (auth.uid() = user_id);

-- IMPORTANTE: Revogar acesso do schema public para esta tabela via API REST
-- Isso garante que mesmo com RLS, a tabela não é acessível via API pública
REVOKE ALL ON public.sessoes_opacas FROM anon;
REVOKE ALL ON public.sessoes_opacas FROM authenticated;