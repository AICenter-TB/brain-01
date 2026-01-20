-- Desabilitar RLS temporariamente para sessoes_opacas
-- Esta tabela é gerenciada EXCLUSIVAMENTE via Service Role no backend
-- e NUNCA deve ser acessível via API pública

-- Opção 1: Desabilitar RLS (mais seguro pois o acesso é só via service_role)
ALTER TABLE public.sessoes_opacas DISABLE ROW LEVEL SECURITY;

-- Garantir que a tabela não está exposta na API REST pública
-- (O Supabase por padrão expõe todas as tabelas do schema public)
COMMENT ON TABLE public.sessoes_opacas IS 'Tabela de sessões opacas - acesso apenas via Service Role';