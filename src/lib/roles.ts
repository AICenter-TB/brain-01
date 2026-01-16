// Project team member permissions (simplified)
// All team members are specialists - PM/PO is defined separately
export const PERMISSIONS = [
  "View",
  "Edit", 
  "Comment"
] as const;

export type Permission = typeof PERMISSIONS[number];

// All team members added to a project are specialists by default
// The PM/PO who creates the project is defined separately in basicInfo.pmpoId
export const DEFAULT_TEAM_PERMISSIONS: Permission[] = ["View", "Edit", "Comment"];

// Legacy exports for backward compatibility
export const PROJECT_ROLES = ["Especialista"] as const;
export type ProjectRole = typeof PROJECT_ROLES[number];

export const ROLE_TEMPLATES: Record<ProjectRole, Permission[]> = {
  "Especialista": ["View", "Edit", "Comment"]
} as const;