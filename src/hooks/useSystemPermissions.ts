/**
 * useSystemPermissions - Hook para permissões do sistema com arquitetura Keyless
 * 
 * Utiliza useSecureAuth para obter dados do usuário e verificar permissões.
 * Mantém compatibilidade com o sistema RBAC existente.
 */

import { useQuery } from '@tanstack/react-query';
import { useSecureAuth } from './useSecureAuth';
import { supabase } from '@/integrations/supabase/client';
import { 
  UserRole, 
  SystemPermission, 
  roleHasPermission,
  ROLE_PERMISSIONS_MATRIX 
} from '@/lib/types/permissions';

interface UseSystemPermissionsReturn {
  userRole: UserRole | null;
  permissions: SystemPermission[];
  loading: boolean;
  hasPermission: (permission: SystemPermission) => boolean;
  // Convenience helpers
  canCreateProject: boolean;
  canEditProject: boolean;
  canExecuteStages: boolean;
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
  // Usar useSecureAuth (arquitetura keyless)
  const { userId, isAuthenticated, loading: authLoading, userProfile } = useSecureAuth();

  // Fetch user role from profiles
  const { data: profileData, isLoading: profileLoading } = useQuery({
    queryKey: ['user-role', userId],
    queryFn: async () => {
      if (!userId) return null;
      
      // Se já temos o userProfile do SecureAuth, usar ele
      if (userProfile?.userRole) {
        return userProfile.userRole as UserRole;
      }
      
      // Fallback: buscar do banco (via RLS)
      const { data, error } = await supabase
        .from('profiles')
        .select('user_role')
        .eq('id', userId)
        .single();

      if (error) {
        console.error('Error fetching user role:', error);
        return null;
      }
      
      return data?.user_role as UserRole | null;
    },
    enabled: !!userId && isAuthenticated && !authLoading,
    staleTime: 5 * 60 * 1000, // 5 minutes
  });

  // Fetch permissions from database (using the function)
  const { data: permissionsData, isLoading: permissionsLoading } = useQuery({
    queryKey: ['user-permissions', userId],
    queryFn: async () => {
      if (!userId) return [];
      
      const { data, error } = await supabase
        .rpc('get_user_permissions', { _user_id: userId });

      if (error) {
        console.error('Error fetching permissions:', error);
        // Fallback to local matrix if DB call fails
        const role = profileData || (userProfile?.userRole as UserRole);
        if (role) {
          return [...ROLE_PERMISSIONS_MATRIX[role]] as SystemPermission[];
        }
        return [];
      }
      
      return (data?.map((p: { permission_name: string }) => p.permission_name) ?? []) as SystemPermission[];
    },
    enabled: !!userId && isAuthenticated && !authLoading,
    staleTime: 5 * 60 * 1000, // 5 minutes
  });

  const loading = authLoading || profileLoading || permissionsLoading;
  const userRole = profileData ?? (userProfile?.userRole as UserRole | null) ?? null;
  const permissions = permissionsData ?? [];

  const hasPermission = (permission: SystemPermission): boolean => {
    // First check DB permissions
    if (permissions.includes(permission)) {
      return true;
    }
    
    // Fallback to local matrix if we have the role
    if (userRole) {
      return roleHasPermission(userRole, permission);
    }
    
    return false;
  };

  return {
    userRole,
    permissions,
    loading,
    hasPermission,
    // Convenience helpers
    canCreateProject: hasPermission('CRIA_PROJETO'),
    canEditProject: hasPermission('EDITA_PROJETO'),
    canExecuteStages: hasPermission('EXECUTA_ETAPAS'),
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
