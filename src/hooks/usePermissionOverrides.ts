/**
 * usePermissionOverrides — Hook para buscar e mutar overrides de permissão por usuário
 */
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { PERMISSION_GROUPS, getDefaultGroupsForRole, UserRole } from '@/lib/types/permissions';

export interface PermissionOverride {
  permission_group: string;
  enabled: boolean;
}

/**
 * Fetch all overrides for a specific user (admin use)
 */
export function useUserPermissionOverrides(userId: string | null) {
  return useQuery({
    queryKey: ['permission-overrides', userId],
    queryFn: async () => {
      if (!userId) return {};
      const { data, error } = await supabase
        .rpc('get_user_permission_overrides', { _user_id: userId });

      if (error) {
        console.error('Error fetching permission overrides:', error);
        return {};
      }

      const map: Record<string, boolean> = {};
      (data || []).forEach((row: PermissionOverride) => {
        map[row.permission_group] = row.enabled;
      });
      return map;
    },
    enabled: !!userId,
    staleTime: 2 * 60 * 1000,
  });
}

/**
 * Fetch overrides for ALL users in bulk (admin table view)
 */
export function useAllPermissionOverrides() {
  return useQuery({
    queryKey: ['all-permission-overrides'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('user_permission_overrides' as any)
        .select('user_id, permission_group, enabled');

      if (error) {
        console.error('Error fetching all overrides:', error);
        return {};
      }

      // Group by user_id
      const byUser: Record<string, Record<string, boolean>> = {};
      (data || []).forEach((row: any) => {
        if (!byUser[row.user_id]) byUser[row.user_id] = {};
        byUser[row.user_id][row.permission_group] = row.enabled;
      });
      return byUser;
    },
    staleTime: 2 * 60 * 1000,
  });
}

/**
 * Compute effective groups: role defaults merged with overrides
 */
export function getEffectiveGroups(
  role: UserRole,
  overrides: Record<string, boolean> = {}
): Record<string, boolean> {
  const defaults = getDefaultGroupsForRole(role);
  // Overrides take priority over defaults
  return { ...defaults, ...overrides };
}

/**
 * Mutation to toggle a single permission group for a user
 */
export function useTogglePermissionOverride() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      userId,
      permissionGroup,
      enabled,
    }: {
      userId: string;
      permissionGroup: string;
      enabled: boolean;
    }) => {
      // Upsert the override
      const { error } = await supabase
        .from('user_permission_overrides' as any)
        .upsert(
          {
            user_id: userId,
            permission_group: permissionGroup,
            enabled,
            updated_at: new Date().toISOString(),
          } as any,
          { onConflict: 'user_id,permission_group' }
        );

      if (error) throw error;

      // Log the permission change to auth_logs
      const { data: currentUser } = await supabase.auth.getUser();
      const adminEmail = currentUser?.user?.email || 'unknown';
      
      await supabase.from('auth_logs').insert({
        event_type: 'permission_changed',
        email: adminEmail,
        user_id: currentUser?.user?.id || null,
        user_agent: `Changed "${permissionGroup}" to ${enabled ? 'ON' : 'OFF'} for user ${userId.slice(-6)}`,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['all-permission-overrides'] });
      queryClient.invalidateQueries({ queryKey: ['permission-overrides'] });
    },
  });
}
