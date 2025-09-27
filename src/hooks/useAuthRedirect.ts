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

    // Don't redirect if already on auth page, admin routes, or other protected routes
    if (location.pathname === '/auth' || 
        location.pathname.startsWith('/admin') ||
        location.pathname.startsWith('/projects') ||
        location.pathname.startsWith('/planning') ||
        location.pathname.startsWith('/marketing') ||
        location.pathname.startsWith('/ai-center')) {
      return;
    }

    // Only redirect on initial login (when on root path)
    if (location.pathname === '/') {
      const redirectPath = USER_TYPE_REDIRECTS[profile.user_type];
      if (redirectPath && redirectPath !== location.pathname) {
        navigate(redirectPath);
      }
    }
  }, [profile, loading, navigate, location.pathname]);

  return {
    shouldRedirect: !loading && profile && location.pathname === '/',
    redirectPath: profile ? USER_TYPE_REDIRECTS[profile.user_type] : '/'
  };
}