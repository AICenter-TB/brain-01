// Sistema de Permissões — Fonte Única da Verdade
// Este documento define a totalidade do sistema de permissões.

// Os 4 papéis oficiais do sistema
export const USER_ROLES = ['admin', 'c_level', 'pm_po', 'especialista'] as const;
export type UserRole = typeof USER_ROLES[number];

// Labels para exibição
export const USER_ROLE_LABELS: Record<UserRole, string> = {
  admin: 'Admin',
  c_level: 'C-Level',
  pm_po: 'PM/PO',
  especialista: 'Especialista'
};

// Descrições para exibição
export const USER_ROLE_DESCRIPTIONS: Record<UserRole, string> = {
  admin: 'Acesso total ao sistema. Gerencia usuários, etapas, agentes e todas as configurações.',
  c_level: 'Acesso executivo. Visualiza dashboards, acessa backoffice e executa buscas completas.',
  pm_po: 'Gerencia projetos. Cria e edita projetos, acessa dashboard PM/PO e outros projetos.',
  especialista: 'Usuário operacional. Apenas executa etapas de projetos.'
};

// As 12 permissões oficiais do sistema
export const SYSTEM_PERMISSIONS = [
  'CRIA_PROJETO',
  'EDITA_PROJETO',
  'EXECUTA_ETAPAS',
  'ACESSA_PM_PO_DASHBOARD',
  'ACESSA_OUTROS_PROJETOS',
  'ACESSA_BACKOFFICE',
  'EXECUTA_BUSCAS_COMPLETAS',
  'ACESSA_PAINEL_ADMINISTRATIVO',
  'CRIA_EDITA_USUARIO',
  'CRIA_EDITA_STAGES',
  'CRIA_EDITA_STAGES_CATEGORY',
  'CRIA_EDITA_AGENTES'
] as const;

export type SystemPermission = typeof SYSTEM_PERMISSIONS[number];

// Descrições das permissões
export const PERMISSION_DESCRIPTIONS: Record<SystemPermission, string> = {
  CRIA_PROJETO: 'Permite criar novos projetos',
  EDITA_PROJETO: 'Permite editar projetos existentes',
  EXECUTA_ETAPAS: 'Permite executar etapas de projetos',
  ACESSA_PM_PO_DASHBOARD: 'Permite acessar o dashboard de PM/PO',
  ACESSA_OUTROS_PROJETOS: 'Permite visualizar projetos de outros usuários',
  ACESSA_BACKOFFICE: 'Permite acessar o backoffice',
  EXECUTA_BUSCAS_COMPLETAS: 'Permite executar buscas completas no sistema',
  ACESSA_PAINEL_ADMINISTRATIVO: 'Permite acessar o painel administrativo',
  CRIA_EDITA_USUARIO: 'Permite criar e editar usuários',
  CRIA_EDITA_STAGES: 'Permite criar e editar stages',
  CRIA_EDITA_STAGES_CATEGORY: 'Permite criar e editar categorias de stages',
  CRIA_EDITA_AGENTES: 'Permite criar e editar agentes'
};

// Matriz de permissões por papel (definição local para fallback/validação)
// FONTE DA VERDADE: Documento "Usuários_Permissões_Acessos_1.xlsx"
export const ROLE_PERMISSIONS_MATRIX: Record<UserRole, readonly SystemPermission[]> = {
  // Admin: TODAS as 12 permissões
  admin: SYSTEM_PERMISSIONS,
  
  // C-Level: Acesso executivo/visualização - NÃO cria/edita/executa
  c_level: [
    'ACESSA_PM_PO_DASHBOARD',
    'ACESSA_OUTROS_PROJETOS',
    'ACESSA_BACKOFFICE',
    'EXECUTA_BUSCAS_COMPLETAS'
  ],
  
  // PM/PO: Gerencia projetos - NÃO acessa backoffice/buscas completas
  pm_po: [
    'CRIA_PROJETO',
    'EDITA_PROJETO',
    'EXECUTA_ETAPAS',
    'ACESSA_PM_PO_DASHBOARD',
    'ACESSA_OUTROS_PROJETOS'
  ],
  
  // Especialista: Apenas executa etapas
  especialista: [
    'EXECUTA_ETAPAS'
  ]
};

// Helper para verificar se um papel tem uma permissão (localmente, sem DB)
export function roleHasPermission(role: UserRole, permission: SystemPermission): boolean {
  return ROLE_PERMISSIONS_MATRIX[role]?.includes(permission) ?? false;
}

// Helper para obter todas as permissões de um papel (localmente, sem DB)
export function getRolePermissions(role: UserRole): readonly SystemPermission[] {
  return ROLE_PERMISSIONS_MATRIX[role] ?? [];
}
