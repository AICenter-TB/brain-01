import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuth } from './useAuth';
import { supabase } from '@/integrations/supabase/client';
import { UserType } from '@/lib/types/userTypes';

interface UserProfile {
  id: string;
  display_name: string | null;
  email: string | null;
  user_type: UserType;
  system_role: 'admin' | 'user';
  cargo?: string | null;
  bio?: string | null;
}

const fetchUserProfile = async (userId: string): Promise<UserProfile | null> => {
  const { data, error } = await supabase
    .rpc('get_user_profile_with_type', { 
      user_id_param: userId 
    });

  if (error) throw error;
  
  return data && data.length > 0 ? (data[0] as UserProfile) : null;
};

export function useUserProfile() {
  const { user, loading: authLoading } = useAuth();
  const queryClient = useQueryClient();

  const { data: profile, isLoading: profileLoading, error } = useQuery({
    queryKey: ['user-profile', user?.id],
    queryFn: () => fetchUserProfile(user!.id),
    enabled: !!user && !authLoading,
    staleTime: 5 * 60 * 1000, // Cache for 5 minutes
    gcTime: 10 * 60 * 1000, // Keep in cache for 10 minutes
  });

  const updateUserTypeMutation = useMutation({
    mutationFn: async (newUserType: UserType) => {
      if (!user) throw new Error('No user');

      const { error } = await supabase
        .from('profiles')
        .update({ user_type: newUserType as any })
        .eq('id', user.id);

      if (error) throw error;
      return newUserType;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['user-profile', user?.id] });
    },
  });

  const updateUserType = async (newUserType: UserType) => {
    try {
      await updateUserTypeMutation.mutateAsync(newUserType);
      return true;
    } catch (err) {
      console.error('Error updating user type:', err);
      return false;
    }
  };

  return {
    profile: profile ?? null,
    loading: authLoading || profileLoading,
    error: error ? (error instanceof Error ? error.message : 'Failed to fetch profile') : null,
    updateUserType,
    isAdmin: profile?.system_role === 'admin' || profile?.user_type === 'admin',
    isProjectManager: profile?.user_type === 'project_manager',
    isAICenter: profile?.user_type === 'ai_center',
    canCreateProjects: profile?.user_type === 'admin' || profile?.user_type === 'project_manager' || profile?.user_type === 'ai_center',
    canAccessPMDashboard: profile?.user_type === 'admin' || profile?.user_type === 'project_manager' || profile?.system_role === 'admin',
    userType: profile?.user_type || 'agent_user'
  };
}