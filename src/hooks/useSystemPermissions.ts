/**
 * useSystemPermissions - Hook para permissões do sistema com arquitetura Keyless
 * 
 * Utiliza useSecureAuth para obter dados do usuário e verificar permissões.
 * Integra overrides da tabela user_permission_overrides.
 */

import { useQuery } from '@tanstack/react-query';
import { useSecureAuth } from './useSecureAuth';
import { supabase } from '@/integrations/supabase/client';
import { 
  UserRole, 
  SystemPermission, 
  roleHasPermission,
  ROLE_PERMISSIONS_MATRIX,
  PERMISSION_GROUPS,
  getDefaultGroupsForRole
} from '@/lib/types/permissions';

interface UseSystemPermissionsReturn {
  userRole: UserRole | null;
  permissions: SystemPermission[];
  loading: boolean;
  hasPermission: (permission: SystemPermission) => boolean;
  canCreateProject: boolean;
  canEditProject: boolean;
  canExecuteStages: boolean;
  canAccessMyProjects: boolean;
  canAccessPMDashboard: boolean;
  canAccessOtherProjects: boolean;
  canAccessBackoffice: boolean;
  canExecuteFullSearch: boolean;
  canAccessAdminPanel: boolean;
  canManageUsers: boolean;
  canManageStages: boolean;
  canManageStageCategories: boolean;
  canManageAgents: boolean;
}

export function useSystemPermissions(): UseSystemPermissionsReturn {
  const { userId, isAuthenticated, loading: authLoading, userProfile } = useSecureAuth();

  const profileData = userProfile?.userRole as UserRole | null;
  const profileLoading = false;

  // Fetch DB permissions from role_permissions
  const { data: permissionsData, isLoading: permissionsLoading } = useQuery({
    queryKey: ['user-permissions', userId],
    queryFn: async () => {
      if (!userId) return [];
      const { data, error } = await supabase
        .rpc('get_user_permissions', { _user_id: userId });

      if (error) {
        console.error('Error fetching permissions:', error);
        const role = profileData || (userProfile?.userRole as UserRole);
        if (role) return [...ROLE_PERMISSIONS_MATRIX[role]] as SystemPermission[];
        return [];
      }
      return (data?.map((p: { permission_name: string }) => p.permission_name) ?? []) as SystemPermission[];
    },
    enabled: !!userId && isAuthenticated && !authLoading,
    staleTime: 5 * 60 * 1000,
  });

  // Fetch permission group overrides
  const { data: overridesData } = useQuery({
    queryKey: ['user-permission-overrides-self', userId],
    queryFn: async () => {
      if (!userId) return {};
      const { data, error } = await supabase
        .rpc('get_user_permission_overrides', { _user_id: userId });

      if (error) {
        console.error('Error fetching permission overrides:', error);
        return {};
      }
      const map: Record<string, boolean> = {};
      (data || []).forEach((row: { permission_group: string; enabled: boolean }) => {
        map[row.permission_group] = row.enabled;
      });
      return map;
    },
    enabled: !!userId && isAuthenticated && !authLoading,
    staleTime: 5 * 60 * 1000,
  });

  const loading = authLoading || profileLoading || permissionsLoading;
  const userRole = profileData ?? (userProfile?.userRole as UserRole | null) ?? null;
  const basePermissions = permissionsData ?? [];

  // Build effective permission set from overrides
  // Key fix: overrides that set a group to FALSE must REMOVE those permissions,
  // even if the role would normally grant them.
  const effectivePermissions = new Set<SystemPermission>(basePermissions);
  const deniedPermissions = new Set<SystemPermission>();

  if (userRole) {
    // Start with role defaults
    const rolePerms = ROLE_PERMISSIONS_MATRIX[userRole];
    for (const perm of rolePerms) {
      effectivePermissions.add(perm);
    }

    // Apply group overrides (defaults merged with DB overrides)
    const defaults = getDefaultGroupsForRole(userRole);
    const effective = { ...defaults, ...(overridesData || {}) };

    for (const group of PERMISSION_GROUPS) {
      const isEnabled = effective[group.key] ?? false;
      for (const perm of group.mappedPermissions) {
        if (isEnabled) {
          effectivePermissions.add(perm);
        } else {
          // Explicitly denied — remove even if role grants it
          effectivePermissions.delete(perm);
          deniedPermissions.add(perm);
        }
      }
    }
  }

  const finalPermissions = Array.from(effectivePermissions);

  const hasPermission = (permission: SystemPermission): boolean => {
    // If explicitly denied by an override, block it regardless of role
    if (deniedPermissions.has(permission)) return false;
    return effectivePermissions.has(permission);
  };

  return {
    userRole,
    permissions: finalPermissions,
    loading,
    hasPermission,
    canCreateProject: hasPermission('CRIA_PROJETO'),
    canEditProject: hasPermission('EDITA_PROJETO'),
    canExecuteStages: hasPermission('EXECUTA_ETAPAS'),
    canAccessMyProjects: hasPermission('ACESSA_MEUS_PROJETOS'),
    canAccessPMDashboard: hasPermission('ACESSA_PM_PO_DASHBOARD'),
    canAccessOtherProjects: hasPermission('ACESSA_OUTROS_PROJETOS'),
    canAccessBackoffice: hasPermission('ACESSA_BACKOFFICE'),
    canExecuteFullSearch: hasPermission('EXECUTA_BUSCAS_COMPLETAS'),
    canAccessAdminPanel: hasPermission('ACESSA_PAINEL_ADMINISTRATIVO'),
    canManageUsers: hasPermission('CRIA_EDITA_USUARIO'),
    canManageStages: hasPermission('CRIA_EDITA_STAGES'),
    canManageStageCategories: hasPermission('CRIA_EDITA_STAGES_CATEGORY'),
    canManageAgents: hasPermission('CRIA_EDITA_AGENTES'),
  };
}
