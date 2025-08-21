export const PERMISSIONS = [
  "Visualizar",
  "Editar", 
  "Comentar",
  "Aprovar",
  "Gerenciar Time",
  "Configurar Projeto"
] as const;

export type Permission = typeof PERMISSIONS[number];

export const PROJECT_ROLES = [
  "Owner",
  "Project Manager", 
  "Product Owner",
  "AI Architect",
  "Data Engineer",
  "Full-stack Dev",
  "Designer",
  "Stakeholder",
  "Convidado"
] as const;

export type ProjectRole = typeof PROJECT_ROLES[number];

export const ROLE_TEMPLATES: Record<ProjectRole, Permission[]> = {
  "Owner": ["Visualizar","Editar","Comentar","Aprovar","Gerenciar Time","Configurar Projeto"],
  "Project Manager": ["Visualizar","Editar","Comentar","Aprovar","Gerenciar Time"],
  "Product Owner": ["Visualizar","Editar","Comentar","Aprovar"],
  "AI Architect": ["Visualizar","Editar","Comentar"],
  "Data Engineer": ["Visualizar","Editar","Comentar"],
  "Full-stack Dev": ["Visualizar","Editar","Comentar"],
  "Designer": ["Visualizar","Comentar"],
  "Stakeholder": ["Visualizar","Comentar","Aprovar"],
  "Convidado": ["Visualizar"]
} as const;