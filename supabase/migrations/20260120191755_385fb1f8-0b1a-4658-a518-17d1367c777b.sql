-- Conceder privilégios ao service_role para a tabela sessoes_opacas
-- A service_role precisa de acesso total para gerenciar sessões opacas

-- Primeiro, garantir que RLS está desabilitado
ALTER TABLE public.sessoes_opacas DISABLE ROW LEVEL SECURITY;

-- Conceder todos os privilégios ao service_role
GRANT ALL ON public.sessoes_opacas TO service_role;

-- Revogar todos os privilégios de anon e authenticated para segurança
REVOKE ALL ON public.sessoes_opacas FROM anon;
REVOKE ALL ON public.sessoes_opacas FROM authenticated;