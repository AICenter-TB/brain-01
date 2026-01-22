import { useState, useEffect } from 'react';
import { useSecureAuth } from './useSecureAuth';
import { useUserProfile } from './useUserProfile';
import { secureClient } from '@/lib/secureClient';

export function useProjectOwnership(projectId?: string) {
  const { userId } = useSecureAuth();
  const { isAdmin, userRole } = useUserProfile();
  const [isOwner, setIsOwner] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!userId || !projectId) {
      setIsOwner(false);
      setLoading(false);
      return;
    }

    const checkOwnership = async () => {
      setLoading(true);
      try {
        const { data, error } = await secureClient
          .from('projects')
          .select('user_id')
          .eq('id', projectId)
          .maybeSingle()
          .execute();

        if (error) {
          console.error('Error checking project ownership:', error);
          setIsOwner(false);
          return;
        }

        // Se não encontrou o projeto, assume que não é owner
        setIsOwner(data?.user_id === userId);
      } catch (error) {
        console.error('Error checking project ownership:', error);
        setIsOwner(false);
      } finally {
        setLoading(false);
      }
    };

    checkOwnership();
  }, [userId, projectId]);

  // Determina se o usuário pode editar (owner ou admin)
  const canEdit = isOwner || isAdmin;
  
  // Determina se é read-only (PM/PO ou Especialista vendo projeto de outro, mas não admin)
  const isReadOnly = !canEdit && (userRole === 'pm_po' || userRole === 'especialista');

  return {
    isOwner,
    canEdit,
    isReadOnly,
    loading
  };
}