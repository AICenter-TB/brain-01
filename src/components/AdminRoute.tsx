import { useAuth } from '@/hooks/useAuth';
import { Navigate } from 'react-router-dom';

interface AdminRouteProps {
  children: React.ReactNode;
}

export default function AdminRoute({ children }: AdminRouteProps) {
  const { user, loading, rolesLoading, isAdmin, userRoles } = useAuth();

  console.log('AdminRoute state:', { 
    user: !!user, 
    loading, 
    rolesLoading, 
    userRoles,
    isAdmin: isAdmin() 
  });

  // Wait for both auth and roles to load
  if (loading || rolesLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="flex items-center gap-2">
          <div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin"></div>
          <span>Verificando permissões...</span>
        </div>
      </div>
    );
  }

  if (!user) {
    console.log('No user, redirecting to auth');
    return <Navigate to="/auth" replace />;
  }

  // Wait for user to have roles loaded (important for existing sessions)
  if (user && userRoles.length === 0 && !rolesLoading) {
    console.log('User has no roles loaded yet, waiting...');
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="flex items-center gap-2">
          <div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin"></div>
          <span>Carregando permissões...</span>
        </div>
      </div>
    );
  }

  if (!isAdmin()) {
    console.log('User is not admin, redirecting to home');
    return <Navigate to="/" replace />;
  }

  console.log('User is admin, rendering children');
  return <>{children}</>;
}