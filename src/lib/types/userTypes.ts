export const USER_TYPES = [
  'admin',
  'project_manager', 
  'agent_user',
  'ai_center'
] as const;

export type UserType = typeof USER_TYPES[number];

export const USER_TYPE_LABELS: Record<UserType, string> = {
  admin: 'Administrator',
  project_manager: 'Project Manager',
  agent_user: 'Agent User',
  ai_center: 'AI Center'
};

export const USER_TYPE_DESCRIPTIONS: Record<UserType, string> = {
  admin: 'Gestão da plataforma. Acesso ao BackOffice e gerenciamento de usuários. Não pode criar etapas/agentes.',
  project_manager: 'Dono/gestor do projeto. Pode criar projetos e gerenciar completamente seus projetos. Acesso ao painel PM/PO.',
  agent_user: 'Usuário operacional. Pode interagir em projetos como membro. Acesso somente leitura em projetos de terceiros.',
  ai_center: 'Super user operacional. Acesso total à plataforma, pode criar/editar etapas e agentes em qualquer projeto.'
};

// Default redirect routes for each user type - all redirect to main dashboard
export const USER_TYPE_REDIRECTS: Record<UserType, string> = {
  admin: '/',
  project_manager: '/',
  agent_user: '/',
  ai_center: '/'
};