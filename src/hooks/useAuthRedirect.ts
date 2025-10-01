import { useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useUserProfile } from './useUserProfile';
import { USER_TYPE_REDIRECTS } from '@/lib/types/userTypes';

export function useAuthRedirect() {
  const navigate = useNavigate();
  const location = useLocation();
  const { profile, loading } = useUserProfile();

  useEffect(() => {
    if (loading || !profile) return;

    // Don't redirect - let users navigate freely
    // All users go to the main dashboard (/) by default from Auth page
  }, [profile, loading, navigate, location.pathname]);

  return {
    shouldRedirect: !loading && profile && location.pathname === '/',
    redirectPath: profile ? USER_TYPE_REDIRECTS[profile.user_type] : '/'
  };
}