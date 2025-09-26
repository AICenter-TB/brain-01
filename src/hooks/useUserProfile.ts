import { useState, useEffect } from 'react';
import { useAuth } from './useAuth';
import { supabase } from '@/integrations/supabase/client';
import { UserType } from '@/lib/types/userTypes';

interface UserProfile {
  id: string;
  display_name: string | null;
  email: string | null;
  user_type: UserType;
  system_role: 'admin' | 'user';
}

export function useUserProfile() {
  const { user, loading: authLoading } = useAuth();
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchProfile = async () => {
      if (!user) {
        setProfile(null);
        setLoading(false);
        return;
      }

      try {
        setLoading(true);
        setError(null);
        
        const { data, error } = await supabase
          .rpc('get_user_profile_with_type', { 
            user_id_param: user.id 
          });

        if (error) {
          throw error;
        }

        if (data && data.length > 0) {
          setProfile(data[0] as UserProfile);
        } else {
          setProfile(null);
        }
      } catch (err) {
        console.error('Error fetching user profile:', err);
        setError(err instanceof Error ? err.message : 'Failed to fetch profile');
      } finally {
        setLoading(false);
      }
    };

    if (!authLoading) {
      fetchProfile();
    }
  }, [user, authLoading]);

  const updateUserType = async (newUserType: UserType) => {
    if (!user || !profile) return false;

    try {
      const { error } = await supabase
        .from('profiles')
        .update({ user_type: newUserType as any })
        .eq('id', user.id);

      if (error) throw error;

      setProfile(prev => prev ? { ...prev, user_type: newUserType } : null);
      return true;
    } catch (err) {
      console.error('Error updating user type:', err);
      setError(err instanceof Error ? err.message : 'Failed to update user type');
      return false;
    }
  };

  return {
    profile,
    loading: loading || authLoading,
    error,
    updateUserType,
    isAdmin: profile?.system_role === 'admin' || profile?.user_type === 'admin',
    userType: profile?.user_type || 'agent_user'
  };
}