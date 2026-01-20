-- Garantir privilégios SQL para o role service_role na tabela de sessões
-- (Sem isso, mesmo com policy RLS, o PostgREST retorna "permission denied")

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.sessoes_opacas TO service_role;

-- Também garantir leitura mínima para 'authenticated' (apenas SELECT), se for necessário para depuração.
-- OBS: A política RLS já restringe para auth.uid() = user_id.
GRANT SELECT ON TABLE public.sessoes_opacas TO authenticated;

-- Manter anon sem acesso
REVOKE ALL ON TABLE public.sessoes_opacas FROM anon;