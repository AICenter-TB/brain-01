import { supabase } from '@/integrations/supabase/client';
import { ProjectRole } from '@/hooks/usePermissions';

export interface ProjectAssignment {
  project_id: string;
  role: ProjectRole;  
  custom_permissions?: string[];
  [key: string]: any; // Allow additional properties for JSON compatibility
}

export interface InvitationData {
  email: string;
  display_name: string;
  password?: string;
  system_role: 'admin' | 'user';
  user_type: 'admin' | 'project_manager' | 'client' | 'agent_user' | 'viewer' | 'ai_center';
  project_assignments: ProjectAssignment[];
  expires_in_days?: number;
  foto_perfil?: string | null;
}

export interface CreateUserResponse {
  success: boolean;
  error?: string;
  user?: any;
  temporaryPassword?: string;
}

export interface PendingInvitation {
  id: string;
  email: string;
  display_name: string;
  system_role: 'admin' | 'user';
  project_assignments: any; // JSON from database
  invitation_token: string;
  expires_at: string;
  status: 'pending' | 'accepted' | 'expired' | 'cancelled';
  created_at: string;
  invited_by: string;
}

class InvitationService {
  async createInvitation(data: InvitationData): Promise<CreateUserResponse> {
    try {
      const { data: authData, error } = await supabase.functions.invoke('create-user', {
        body: {
          email: data.email,
          display_name: data.display_name,
          password: data.password,
          user_type: data.user_type,
          system_role: data.system_role,
          project_assignments: data.project_assignments,
          foto_perfil: data.foto_perfil
        }
      });

      if (error) {
        return { success: false, error: error.message };
      }

      if (!authData.success) {
        return { success: false, error: authData.error };
      }

      return { 
        success: true, 
        user: authData.user,
        temporaryPassword: authData.temporaryPassword 
      };
    } catch (error) {
      console.error('Error creating user:', error);
      return { success: false, error: 'Failed to create user' };
    }
  }

  async getPendingInvitations(): Promise<PendingInvitation[]> {
    try {
      const { data, error } = await supabase
        .from('user_invitations')
        .select(`
          id,
          email,
          display_name,
          system_role,
          project_assignments,
          invitation_token,
          expires_at,
          status,
          created_at,
          invited_by
        `)
        .eq('status', 'pending')
        .order('created_at', { ascending: false });

      if (error) {
        console.error('Error fetching pending invitations:', error);
        return [];
      }

      return data as PendingInvitation[] || [];
    } catch (error) {
      console.error('Error fetching pending invitations:', error);
      return [];
    }
  }

  async cancelInvitation(invitationId: string): Promise<{ success: boolean; error?: string }> {
    try {
      const { error } = await supabase
        .from('user_invitations')
        .update({ status: 'cancelled' })
        .eq('id', invitationId);

      if (error) {
        return { success: false, error: error.message };
      }

      return { success: true };
    } catch (error) {
      return { success: false, error: 'Failed to cancel invitation' };
    }
  }

  async resendInvitation(invitationId: string): Promise<{ success: boolean; error?: string }> {
    try {
      const newToken = this.generateInvitationToken();
      const expiresAt = new Date();
      expiresAt.setDate(expiresAt.getDate() + 7);

      const { error } = await supabase
        .from('user_invitations')
        .update({ 
          invitation_token: newToken,
          expires_at: expiresAt.toISOString(),
          status: 'pending'
        })
        .eq('id', invitationId);

      if (error) {
        return { success: false, error: error.message };
      }

      return { success: true };
    } catch (error) {
      return { success: false, error: 'Failed to resend invitation' };
    }
  }

  async acceptInvitation(token: string, userId: string): Promise<{ success: boolean; error?: string }> {
    try {
      // Get invitation details
      const { data: invitation, error: fetchError } = await supabase
        .from('user_invitations')
        .select('*')
        .eq('invitation_token', token)
        .eq('status', 'pending')
        .single();

      if (fetchError || !invitation) {
        return { success: false, error: 'Invalid or expired invitation' };
      }

      // Check if invitation is expired
      if (new Date(invitation.expires_at) < new Date()) {
        await supabase
          .from('user_invitations')
          .update({ status: 'expired' })
          .eq('id', invitation.id);
        
        return { success: false, error: 'Invitation has expired' };
      }

      // Update user role if needed
      if (invitation.system_role === 'admin') {
        await supabase
          .from('user_roles')
          .upsert({ user_id: userId, role: 'admin' });
      }

      // Create project role assignments
      if (invitation.project_assignments && Array.isArray(invitation.project_assignments) && invitation.project_assignments.length > 0) {
        const projectRoles = invitation.project_assignments.map((assignment: any) => ({
          user_id: userId,
          project_id: assignment.project_id,
          role: assignment.role,
          custom_permissions: assignment.custom_permissions || [],
          assigned_by: invitation.invited_by,
        }));

        await supabase
          .from('project_roles')
          .upsert(projectRoles);
      }

      // Mark invitation as accepted
      await supabase
        .from('user_invitations')
        .update({ 
          status: 'accepted',
          accepted_at: new Date().toISOString()
        })
        .eq('id', invitation.id);

      return { success: true };
    } catch (error) {
      return { success: false, error: 'Failed to accept invitation' };
    }
  }

  private generateInvitationToken(): string {
    const array = new Uint8Array(32);
    crypto.getRandomValues(array);
    return Array.from(array, byte => byte.toString(16).padStart(2, '0')).join('');
  }

  private generateTemporaryPassword(): string {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#$%^&*';
    let password = '';
    for (let i = 0; i < 12; i++) {
      password += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return password;
  }
}

export const invitationService = new InvitationService();