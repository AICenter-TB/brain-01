-- ============================================
-- FASE 1: Quick Wins de Segurança - Correção de RLS Policies Permissivas
-- ============================================

-- 1. Corrigir policy de INSERT em clients que usa WITH CHECK (true)
-- O problema: Qualquer usuário autenticado pode criar clientes
-- A solução: Apenas admins podem criar clientes (já existe uma policy ALL para admins)

-- Primeiro, remover a policy permissiva
DROP POLICY IF EXISTS "Authenticated users can create clients" ON public.clients;

-- Criar nova policy mais restritiva - apenas admins podem criar
CREATE POLICY "Only admins can create clients"
ON public.clients
FOR INSERT
TO authenticated
WITH CHECK (public.has_role(auth.uid(), 'admin'::app_role));

-- 2. Verificar e ajustar a policy de SELECT em clients
-- A policy atual usa USING (true) para SELECT, o que é aceitável para dados públicos
-- No entanto, se clientes devem ser restritos, ajustar conforme necessário
-- Por enquanto, mantemos a visualização pública mas documentamos

-- 3. Adicionar comentários de documentação de segurança
COMMENT ON POLICY "Only admins can create clients" ON public.clients IS 
'Restrição de segurança: Apenas administradores podem criar novos clientes. 
Implementado na Fase 1 de Quick Wins de Segurança.';

COMMENT ON POLICY "Authenticated users can view clients" ON public.clients IS 
'ATENÇÃO: Esta policy permite que qualquer usuário autenticado visualize clientes. 
Isso é intencional para funcionalidade de seleção em formulários.';

-- 4. Garantir que stage_categories tenha restrições adequadas
-- A policy de SELECT com USING (true) é aceitável para dados de referência
-- Mas documentar para clareza
COMMENT ON POLICY "Users can view stage categories" ON public.stage_categories IS 
'Dados de referência públicos para usuários autenticados. 
Apenas admins podem criar/editar via policy específica.';

-- 5. Garantir que stages tenha restrições adequadas
COMMENT ON POLICY "Users can view stages" ON public.stages IS 
'Dados de referência públicos para usuários autenticados.
Apenas admins podem criar/editar via policy específica.';

-- 6. Garantir que project_types tenha restrições adequadas  
COMMENT ON POLICY "Everyone can view project types" ON public.project_types IS 
'Dados de referência públicos para usuários autenticados.
Apenas admins podem criar/editar via policy específica.';

-- 7. Garantir que sectors tenha restrições adequadas
COMMENT ON POLICY "Everyone can view sectors" ON public.sectors IS 
'Dados de referência públicos para usuários autenticados.
Apenas admins podem criar/editar via policy específica.';

-- 8. Adicionar índices para melhorar performance de RLS policies
-- Índice para consultas frequentes de user_roles
CREATE INDEX IF NOT EXISTS idx_user_roles_user_id_role ON public.user_roles(user_id, role);

-- Índice para consultas de project_roles
CREATE INDEX IF NOT EXISTS idx_project_roles_project_user ON public.project_roles(project_id, user_id);

-- Índice para consultas de projects por user_id
CREATE INDEX IF NOT EXISTS idx_projects_user_id ON public.projects(user_id);

-- Índice para consultas de projects por pm_po_id
CREATE INDEX IF NOT EXISTS idx_projects_pm_po_id ON public.projects(pm_po_id);