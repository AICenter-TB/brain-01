/**
 * useUserProfile - Hook para perfil do usuário com arquitetura Keyless
 * 
 * Utiliza useSecureAuth para obter dados do usuário.
 * Não faz chamadas diretas ao Supabase para evitar erros de RLS.
 */

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useSecureAuth } from './useSecureAuth';
import { UserRole, roleHasPermission } from '@/lib/types/permissions';
import { entityApi } from '@/lib/secureClient';

interface UserProfile {
  id: string;
  display_name: string | null;
  email: string | null;
  user_role: UserRole;
  cargo?: string | null;
  bio?: string | null;
  foto_perfil?: string | null;
}

export function useUserProfile() {
  // Usar useSecureAuth (arquitetura keyless)
  const { userId, isAuthenticated, loading: authLoading, userProfile: secureProfile, rolesLoading } = useSecureAuth();
  const queryClient = useQueryClient();

  // Construir profile a partir dos dados do SecureAuth (evita chamadas diretas ao Supabase)
  const profile: UserProfile | null = secureProfile ? {
    id: secureProfile.id,
    display_name: secureProfile.displayName,
    email: secureProfile.email,
    user_role: (secureProfile.userRole as UserRole) || 'especialista',
    cargo: secureProfile.cargo,
    bio: (secureProfile as any).bio ?? null,
    foto_perfil: secureProfile.fotoPerfil,
  } : null;

  const updateUserRoleMutation = useMutation({
    mutationFn: async (newUserRole: UserRole) => {
      if (!userId) throw new Error('No user');

      // Usar profiles-api para atualizar (arquitetura keyless)
      const { error } = await entityApi.call('profiles-api', 'atualizar', {
        id: userId,
        userRole: newUserRole,
      });

      if (error) throw new Error(error.message || 'Erro ao atualizar role');
      return newUserRole;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['user-profile', userId] });
      queryClient.invalidateQueries({ queryKey: ['user-permissions', userId] });
      queryClient.invalidateQueries({ queryKey: ['user-role', userId] });
    },
  });

  const updateUserRole = async (newUserRole: UserRole) => {
    try {
      await updateUserRoleMutation.mutateAsync(newUserRole);
      return true;
    } catch (err) {
      console.error('Error updating user role:', err);
      return false;
    }
  };

  const userRole = profile?.user_role || (secureProfile?.userRole as UserRole) || 'especialista';

  return {
    profile: profile ?? null,
    loading: authLoading || rolesLoading,
    error: null,
    updateUserRole,
    // Permission checks based on new system
    isAdmin: userRole === 'admin',
    isCLevel: userRole === 'c_level',
    isPMPO: userRole === 'pm_po',
    isEspecialista: userRole === 'especialista',
    // Convenience permission checks
    canCreateProjects: roleHasPermission(userRole, 'CRIA_PROJETO'),
    canAccessPMDashboard: roleHasPermission(userRole, 'ACESSA_PM_PO_DASHBOARD'),
    canAccessBackoffice: roleHasPermission(userRole, 'ACESSA_BACKOFFICE'),
    canAccessAdminPanel: roleHasPermission(userRole, 'ACESSA_PAINEL_ADMINISTRATIVO'),
    userRole
  };
}