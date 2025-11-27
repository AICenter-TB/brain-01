import { useState, useEffect } from 'react';
import { useAuth } from './useAuth';
import { useUserProfile } from './useUserProfile';
import { supabase } from '@/integrations/supabase/client';

export function useProjectOwnership(projectId?: string) {
  const { user } = useAuth();
  const { isAdmin, userType } = useUserProfile();
  const [isOwner, setIsOwner] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user || !projectId) {
      setIsOwner(false);
      setLoading(false);
      return;
    }

    const checkOwnership = async () => {
      setLoading(true);
      try {
        const { data, error } = await supabase
          .from('projects')
          .select('user_id')
          .eq('id', projectId)
          .single();

        if (error) throw error;

        setIsOwner(data.user_id === user.id);
      } catch (error) {
        console.error('Error checking project ownership:', error);
        setIsOwner(false);
      } finally {
        setLoading(false);
      }
    };

    checkOwnership();
  }, [user?.id, projectId]);

  // Determina se o usuário pode editar (owner ou admin com user_type admin/ai_center)
  const canEdit = isOwner || (isAdmin && (userType === 'admin' || userType === 'ai_center'));
  
  // Determina se é read-only (PM ou Agent User vendo projeto de outro)
  const isReadOnly = !canEdit && (userType === 'project_manager' || userType === 'agent_user');

  return {
    isOwner,
    canEdit,
    isReadOnly,
    loading
  };
}
