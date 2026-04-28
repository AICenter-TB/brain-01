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
 * Fetch overrides for ALL users in bulk (admin table view) — via Edge Function
 */
export function useAllPermissionOverrides() {
  return useQuery({
    queryKey: ['all-permission-overrides'],
    queryFn: async () => {
      const opaqueToken = localStorage.getItem('brainLink_opaque_token') || '';
      const csrfToken = localStorage.getItem('brainLink_csrf_token') || '';

      const { data, error } = await supabase.functions.invoke('manage-permission-overrides', {
        body: { action: 'list_all' },
        headers: {
          'x-opaque-token': opaqueToken,
          'x-csrf-token': csrfToken,
        },
      });

      if (error) {
        console.error('Error fetching all overrides:', error);
        return {};
      }

      const rows = (data?.data || []) as Array<{ user_id: string; permission_group: string; enabled: boolean }>;
      const byUser: Record<string, Record<string, boolean>> = {};
      rows.forEach((row) => {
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
  return { ...defaults, ...overrides };
}

/**
 * Mutation to toggle a single permission group for a user — via Edge Function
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
      const opaqueToken = localStorage.getItem('brainLink_opaque_token') || '';
      const csrfToken = localStorage.getItem('brainLink_csrf_token') || '';

      const { error } = await supabase.functions.invoke('manage-permission-overrides', {
        body: { action: 'toggle', userId, permissionGroup, enabled },
        headers: {
          'x-opaque-token': opaqueToken,
          'x-csrf-token': csrfToken,
        },
      });

      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['all-permission-overrides'] });
      queryClient.invalidateQueries({ queryKey: ['permission-overrides'] });
      queryClient.invalidateQueries({ queryKey: ['user-permission-overrides-self'] });
    },
  });
}

