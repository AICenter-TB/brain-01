import { memo } from 'react';
import { useSystemPermissions } from '@/hooks/useSystemPermissions';
import { Navigate } from 'react-router-dom';

interface AdminRouteProps {
  children: React.ReactNode;
}

function AdminRouteComponent({ children }: AdminRouteProps) {
  const { canAccessAdminPanel, loading, userRole } = useSystemPermissions();

  // Wait for permissions to load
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

  if (!userRole) {
    return <Navigate to="/auth" replace />;
  }

  if (!canAccessAdminPanel) {
    return <Navigate to="/" replace />;
  }

  return <>{children}</>;
}

export default memo(AdminRouteComponent);