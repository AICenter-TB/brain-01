import { useUserProfile } from '@/hooks/useUserProfile';
import { Navigate } from 'react-router-dom';

interface AdminRouteProps {
  children: React.ReactNode;
}

export default function AdminRoute({ children }: AdminRouteProps) {
  const { profile, loading, isAdmin } = useUserProfile();

  console.log('AdminRoute state:', { 
    profile: !!profile, 
    loading, 
    isAdmin,
    userType: profile?.user_type,
    systemRole: profile?.system_role
  });

  // Wait for profile to load
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="flex items-center gap-2">
          <div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin"></div>
          <span>Verificando permissões...</span>
        </div>
      </div>
    );
  }

  if (!profile) {
    console.log('No profile, redirecting to auth');
    return <Navigate to="/auth" replace />;
  }

  if (!isAdmin) {
    console.log('User is not admin, redirecting to home');
    return <Navigate to="/" replace />;
  }

  console.log('User is admin, rendering children');
  return <>{children}</>;
}