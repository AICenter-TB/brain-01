import { useState, useEffect } from 'react';
import { useSecureAuth } from './useSecureAuth';
import { useUserProfile } from './useUserProfile';
import { secureClient } from '@/lib/secureClient';

export function useProjectOwnership(projectId?: string) {
  const { userId } = useSecureAuth();
  const { isAdmin, userRole } = useUserProfile();
  const [isOwner, setIsOwner] = useState(false);
  const [isMember, setIsMember] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!userId || !projectId) {
      setIsOwner(false);
      setIsMember(false);
      setLoading(false);
      return;
    }

    const checkOwnership = async () => {
      setLoading(true);
      try {
        // Check ownership (user_id or pm_po_id)
        const { data, error } = await secureClient
          .from('projects')
          .select('user_id, pm_po_id')
          .eq('id', projectId)
          .maybeSingle()
          .execute();

        if (error) {
          console.error('Error checking project ownership:', error);
          setIsOwner(false);
          setIsMember(false);
          return;
        }

        const ownerMatch = data?.user_id === userId || data?.pm_po_id === userId;
        setIsOwner(ownerMatch);

        // If not owner/admin, check if user is a project member via project_roles
        if (!ownerMatch && !isAdmin) {
          const { data: roleData, error: roleError } = await secureClient
            .from('project_roles')
            .select('role')
            .eq('project_id', projectId)
            .eq('user_id', userId)
            .maybeSingle()
            .execute();

          if (!roleError && roleData) {
            setIsMember(true);
          } else {
            setIsMember(false);
          }
        } else {
          setIsMember(false);
        }
      } catch (error) {
        console.error('Error checking project ownership:', error);
        setIsOwner(false);
        setIsMember(false);
      } finally {
        setLoading(false);
      }
    };

    checkOwnership();
  }, [userId, projectId, isAdmin]);

  // Owner, admin, or any project member can edit
  const canEdit = isOwner || isAdmin || isMember;
  
  // Read-only only if user has NO relationship with the project
  const isReadOnly = !canEdit;

  return {
    isOwner,
    isMember,
    canEdit,
    isReadOnly,
    loading
  };
}