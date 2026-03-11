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
  'ACESSA_MEUS_PROJETOS',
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
  ACESSA_MEUS_PROJETOS: 'Permite acessar e visualizar projetos próprios',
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
    'ACESSA_MEUS_PROJETOS',
    'ACESSA_PM_PO_DASHBOARD',
    'ACESSA_OUTROS_PROJETOS'
  ],
  
  // Especialista: Apenas executa etapas e acessa seus projetos
  especialista: [
    'EXECUTA_ETAPAS',
    'ACESSA_MEUS_PROJETOS'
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

// ============================================================
// PERMISSION GROUPS — 7 toggles exibidos na tabela de usuários
// ============================================================

export interface PermissionGroupDef {
  key: string;
  label: string;
  description: string;
  mappedPermissions: SystemPermission[];
}

export const PERMISSION_GROUPS: PermissionGroupDef[] = [
  {
    key: 'create_project',
    label: 'Create Project',
    description: 'Permite criar novos projetos',
    mappedPermissions: ['CRIA_PROJETO'],
  },
  {
    key: 'edit_project',
    label: 'Edit Project',
    description: 'Permite editar projetos existentes',
    mappedPermissions: ['EDITA_PROJETO'],
  },
  {
    key: 'task_execution',
    label: 'Task Execution',
    description: 'Executar etapas, ver cronograma, executar tasks',
    mappedPermissions: ['EXECUTA_ETAPAS'],
  },
  {
    key: 'view_all_projects',
    label: 'View All Projects',
    description: 'Visualizar projetos de outros usuários e dashboard PM/PO',
    mappedPermissions: ['ACESSA_OUTROS_PROJETOS', 'ACESSA_PM_PO_DASHBOARD'],
  },
  {
    key: 'my_projects',
    label: 'My Projects',
    description: 'Acessar e visualizar projetos próprios',
    mappedPermissions: ['ACESSA_MEUS_PROJETOS'],
  },
  {
    key: 'backoffice',
    label: 'BackOffice',
    description: 'Acessar backoffice e buscas completas',
    mappedPermissions: ['ACESSA_BACKOFFICE', 'EXECUTA_BUSCAS_COMPLETAS'],
  },
  {
    key: 'admin',
    label: 'Admin',
    description: 'Full Access: criar agentes, stages, gerenciar usuários, painel administrativo',
    mappedPermissions: [
      'ACESSA_PAINEL_ADMINISTRATIVO',
      'CRIA_EDITA_USUARIO',
      'CRIA_EDITA_STAGES',
      'CRIA_EDITA_STAGES_CATEGORY',
      'CRIA_EDITA_AGENTES',
    ],
  },
];

// Defaults por role: quais grupos estão ON por default
export const ROLE_DEFAULT_GROUPS: Record<UserRole, string[]> = {
  admin: ['create_project', 'edit_project', 'task_execution', 'view_all_projects', 'my_projects', 'backoffice', 'admin'],
  c_level: ['view_all_projects', 'backoffice'],
  pm_po: ['create_project', 'edit_project', 'task_execution', 'view_all_projects', 'my_projects'],
  especialista: ['task_execution', 'my_projects'],
};

// Helper: retorna o mapa de grupos default para um role
export function getDefaultGroupsForRole(role: UserRole): Record<string, boolean> {
  const defaults: Record<string, boolean> = {};
  for (const group of PERMISSION_GROUPS) {
    defaults[group.key] = ROLE_DEFAULT_GROUPS[role]?.includes(group.key) ?? false;
  }
  return defaults;
}
