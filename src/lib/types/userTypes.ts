export const USER_TYPES = [
  'admin',
  'project_manager', 
  'client',
  'agent_user',
  'viewer'
] as const;

export type UserType = typeof USER_TYPES[number];

export const USER_TYPE_LABELS: Record<UserType, string> = {
  admin: 'Administrator',
  project_manager: 'Project Manager',
  client: 'Client',
  agent_user: 'Agent User', 
  viewer: 'Viewer'
};

export const USER_TYPE_DESCRIPTIONS: Record<UserType, string> = {
  admin: 'Full system access and user management',
  project_manager: 'Manage projects and teams',
  client: 'View and manage client projects',
  agent_user: 'Standard user with AI agent access',
  viewer: 'Read-only access to assigned content'
};

// Default redirect routes for each user type
export const USER_TYPE_REDIRECTS: Record<UserType, string> = {
  admin: '/admin',
  project_manager: '/projects',
  client: '/projects', // Could be a client-specific dashboard
  agent_user: '/', // Main dashboard
  viewer: '/projects' // Read-only project view
};