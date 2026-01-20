-- Tabela de sessões opacas deve ser acessível APENAS via Service Role.
-- Para evitar conflitos de RLS + grants em Edge Functions, vamos:
-- 1) Desabilitar RLS
-- 2) Revogar qualquer privilégio de anon/authenticated
-- 3) Garantir GRANT completo ao service_role

ALTER TABLE public.sessoes_opacas DISABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.sessoes_opacas FROM anon;
REVOKE ALL ON TABLE public.sessoes_opacas FROM authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.sessoes_opacas TO service_role;

COMMENT ON TABLE public.sessoes_opacas IS 'Tabela de sessoes opacas (keyless). Acesso EXCLUSIVO via service_role em Edge Functions. Nao expor ao cliente.';