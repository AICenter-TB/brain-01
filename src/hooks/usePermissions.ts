import { useState, useEffect } from 'react';
import { useAuth } from './useAuth';
import { supabase } from '@/integrations/supabase/client';

export type ProjectRole = 'owner' | 'manager' | 'member' | 'viewer' | 'guest';
export type Permission = 
  | 'view_project' | 'edit_project' | 'delete_project'
  | 'manage_team' | 'invite_members' | 'manage_stages' 
  | 'view_stages' | 'comment_project' | 'approve_changes'
  | 'create_project' | 'interact_agents' | 'manage_documents'
  | 'edit_scope' | 'request_stages' | 'request_agents'
  | 'access_backoffice' | 'manage_users' | 'create_stages_agents';

interface ProjectRoleData {
  role: ProjectRole;
  custom_permissions: any; // JSON type from Supabase
}

export function usePermissions(projectId?: string) {
  const { user, isAdmin, userRoles } = useAuth();
  const [userProjectRole, setUserProjectRole] = useState<ProjectRoleData | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!user || !projectId) {
      setUserProjectRole(null);
      return;
    }

    const fetchUserProjectRole = async () => {
      setLoading(true);
      try {
        const { data, error } = await supabase
          .from('project_roles')
          .select('role, custom_permissions')
          .eq('user_id', user.id)
          .eq('project_id', projectId)
          .single();

        if (error && error.code !== 'PGRST116') { // Not found error
          console.error('Error fetching user project role:', error);
          return;
        }

        setUserProjectRole(data || null);
      } catch (error) {
        console.error('Error fetching user project role:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchUserProjectRole();
  }, [user?.id, projectId]); // Use user.id instead of user object to avoid unnecessary re-renders

  const hasPermission = (permission: Permission): boolean => {
    if (!user) return false;
    
    // Check if user is admin using userRoles directly to avoid infinite loops
    const isUserAdmin = userRoles?.includes('admin') || false;
    
    // Admin has full access to everything, including creating stages/agents
    if (isUserAdmin) {
      return true;
    }
    
    if (!userProjectRole) return false;

    const { role, custom_permissions } = userProjectRole;

    // Check custom permissions first
    if (Array.isArray(custom_permissions) && custom_permissions.includes(permission)) {
      return true;
    }

    // Check role-based permissions
    switch (role) {
      case 'owner':
        return true;
      case 'manager':
        return ['view_project', 'edit_project', 'manage_team', 'invite_members', 'manage_stages', 'view_stages', 'comment_project', 'interact_agents', 'manage_documents', 'edit_scope', 'request_stages', 'request_agents', 'approve_changes', 'create_project'].includes(permission);
      case 'member':
        return ['view_project', 'view_stages', 'interact_agents', 'comment_project'].includes(permission);
      case 'viewer':
        return ['view_project', 'view_stages'].includes(permission);
      case 'guest':
        return ['view_project'].includes(permission);
      default:
        return false;
    }
  };

  const canViewProject = () => hasPermission('view_project');
  const canEditProject = () => hasPermission('edit_project');
  const canDeleteProject = () => hasPermission('delete_project');
  const canManageTeam = () => hasPermission('manage_team');
  const canInviteMembers = () => hasPermission('invite_members');
  const canManageStages = () => hasPermission('manage_stages');
  const canViewStages = () => hasPermission('view_stages');
  const canCommentProject = () => hasPermission('comment_project');
  const canApproveChanges = () => hasPermission('approve_changes');
  const canCreateProject = () => hasPermission('create_project');
  const canInteractAgents = () => hasPermission('interact_agents');
  const canManageDocuments = () => hasPermission('manage_documents');
  const canEditScope = () => hasPermission('edit_scope');
  const canRequestStages = () => hasPermission('request_stages');
  const canRequestAgents = () => hasPermission('request_agents');
  const canAccessBackoffice = () => hasPermission('access_backoffice');
  const canManageUsers = () => hasPermission('manage_users');
  const canCreateStagesAgents = () => hasPermission('create_stages_agents');

  const getUserProjectRole = (): ProjectRole | null => {
    return userProjectRole?.role || null;
  };

  const isProjectOwner = (): boolean => {
    const isUserAdmin = userRoles?.includes('admin') || false;
    // Admins always have owner-level access to all projects
    return isUserAdmin || userProjectRole?.role === 'owner';
  };

  const isProjectManager = (): boolean => {
    const isUserAdmin = userRoles?.includes('admin') || false;
    // Admins always have manager-level access to all projects
    return isUserAdmin || ['owner', 'manager'].includes(userProjectRole?.role || '');
  };

  return {
    userProjectRole: userProjectRole?.role || null,
    loading,
    hasPermission,
    canViewProject,
    canEditProject,
    canDeleteProject,
    canManageTeam,
    canInviteMembers,
    canManageStages,
    canViewStages,
    canCommentProject,
    canApproveChanges,
    canCreateProject,
    canInteractAgents,
    canManageDocuments,
    canEditScope,
    canRequestStages,
    canRequestAgents,
    canAccessBackoffice,
    canManageUsers,
    canCreateStagesAgents,
    getUserProjectRole,
    isProjectOwner,
    isProjectManager,
  };
}