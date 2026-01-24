-- Corrigir permissões do C-Level conforme documento oficial
-- REMOVER: CRIA_PROJETO, EDITA_PROJETO, EXECUTA_ETAPAS do C-Level

-- 1. Remover permissões que C-Level NÃO deve ter
DELETE FROM role_permissions 
WHERE role = 'c_level' 
AND permission_id IN (
  SELECT id FROM permissions WHERE name IN ('CRIA_PROJETO', 'EDITA_PROJETO', 'EXECUTA_ETAPAS')
);

-- 2. Verificar e garantir que as permissões corretas estão associadas
-- C-Level deve ter APENAS: ACESSA_PM_PO_DASHBOARD, ACESSA_OUTROS_PROJETOS, ACESSA_BACKOFFICE, EXECUTA_BUSCAS_COMPLETAS

-- Inserir apenas as permissões corretas (ignorar se já existem)
INSERT INTO role_permissions (role, permission_id)
SELECT 'c_level', id FROM permissions 
WHERE name IN ('ACESSA_PM_PO_DASHBOARD', 'ACESSA_OUTROS_PROJETOS', 'ACESSA_BACKOFFICE', 'EXECUTA_BUSCAS_COMPLETAS')
ON CONFLICT (role, permission_id) DO NOTHING;