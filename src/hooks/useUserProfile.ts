/**
 * useUserProfile - Hook para perfil do usuário com arquitetura Keyless
 * 
 * Utiliza useSecureAuth para obter dados do usuário.
 * Busca dados adicionais do perfil via profiles-api.
 */

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useSecureAuth } from './useSecureAuth';
import { supabase } from '@/integrations/supabase/client';
import { UserRole, roleHasPermission } from '@/lib/types/permissions';

interface UserProfile {
  id: string;
  display_name: string | null;
  email: string | null;
  user_role: UserRole;
  cargo?: string | null;
  bio?: string | null;
  foto_perfil?: string | null;
}

const fetchUserProfile = async (userId: string): Promise<UserProfile | null> => {
  const { data, error } = await supabase
    .from('profiles')
    .select('id, display_name, email, user_role, cargo, bio, foto_perfil')
    .eq('id', userId)
    .single();

  if (error) throw error;
  
  return data ? {
    ...data,
    user_role: (data.user_role as UserRole) || 'especialista'
  } : null;
};

export function useUserProfile() {
  // Usar useSecureAuth (arquitetura keyless)
  const { userId, isAuthenticated, loading: authLoading, userProfile: secureProfile } = useSecureAuth();
  const queryClient = useQueryClient();

  const { data: profile, isLoading: profileLoading, error } = useQuery({
    queryKey: ['user-profile', userId],
    queryFn: () => fetchUserProfile(userId!),
    enabled: !!userId && isAuthenticated && !authLoading,
    staleTime: 5 * 60 * 1000,
    gcTime: 10 * 60 * 1000,
    // Usar dados do SecureAuth como initialData se disponível
    initialData: secureProfile ? {
      id: secureProfile.id,
      display_name: secureProfile.displayName,
      email: secureProfile.email,
      user_role: (secureProfile.userRole as UserRole) || 'especialista',
      cargo: secureProfile.cargo,
      bio: null,
      foto_perfil: secureProfile.fotoPerfil,
    } : undefined,
  });

  const updateUserRoleMutation = useMutation({
    mutationFn: async (newUserRole: UserRole) => {
      if (!userId) throw new Error('No user');

      const { error } = await supabase
        .from('profiles')
        .update({ user_role: newUserRole as any })
        .eq('id', userId);

      if (error) throw error;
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
    loading: authLoading || profileLoading,
    error: error ? (error instanceof Error ? error.message : 'Failed to fetch profile') : null,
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