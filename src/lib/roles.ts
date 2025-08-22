export const PERMISSIONS = [
  "View",
  "Edit", 
  "Comment",
  "Approve",
  "Manage Team",
  "Configure Project"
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
  "Guest"
] as const;

export type ProjectRole = typeof PROJECT_ROLES[number];

export const ROLE_TEMPLATES: Record<ProjectRole, Permission[]> = {
  "Owner": ["View","Edit","Comment","Approve","Manage Team","Configure Project"],
  "Project Manager": ["View","Edit","Comment","Approve","Manage Team"],
  "Product Owner": ["View","Edit","Comment","Approve"],
  "AI Architect": ["View","Edit","Comment"],
  "Data Engineer": ["View","Edit","Comment"],
  "Full-stack Dev": ["View","Edit","Comment"],
  "Designer": ["View","Comment"],
  "Stakeholder": ["View","Comment","Approve"],
  "Guest": ["View"]
} as const;