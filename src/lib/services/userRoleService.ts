import { supabase } from "@/integrations/supabase/client";

export type SystemRole = 'admin' | 'moderator' | 'user';

export const userRoleService = {
  async getUserSystemRole(userId: string): Promise<SystemRole | null> {
    const { data, error } = await supabase
      .from('user_roles')
      .select('role')
      .eq('user_id', userId)
      .single();

    if (error || !data) {
      return null;
    }

    return data.role as SystemRole;
  },

  async setUserSystemRole(userId: string, role: SystemRole): Promise<void> {
    // First, check if user already has a role
    const { data: existing } = await supabase
      .from('user_roles')
      .select('id')
      .eq('user_id', userId)
      .single();

    if (existing) {
      // Update existing role
      const { error } = await supabase
        .from('user_roles')
        .update({ role: role as any })
        .eq('user_id', userId);

      if (error) {
        console.error('Error updating user role:', error);
        throw error;
      }
    } else {
      // Insert new role
      const { error } = await supabase
        .from('user_roles')
        .insert({
          user_id: userId,
          role: role as any
        });

      if (error) {
        console.error('Error inserting user role:', error);
        throw error;
      }
    }
  },

  async removeUserSystemRole(userId: string): Promise<void> {
    const { error } = await supabase
      .from('user_roles')
      .delete()
      .eq('user_id', userId);

    if (error) {
      console.error('Error removing user role:', error);
      throw error;
    }
  }
};
