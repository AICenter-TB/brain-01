-- Remover políticas RLS "órfãs" da tabela sessoes_opacas (RLS está desabilitado)
-- Isso resolve o warning "Policy Exists RLS Disabled"

DROP POLICY IF EXISTS "Service role full access" ON public.sessoes_opacas;
DROP POLICY IF EXISTS "Users can view own sessions" ON public.sessoes_opacas;