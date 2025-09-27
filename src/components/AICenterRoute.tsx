import { ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { useUserProfile } from '@/hooks/useUserProfile';
import { Loader2 } from 'lucide-react';

interface AICenterRouteProps {
  children: ReactNode;
}

export default function AICenterRoute({ children }: AICenterRouteProps) {
  const { user, loading: authLoading } = useAuth();
  const { profile, loading: profileLoading } = useUserProfile();

  const loading = authLoading || profileLoading;

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="flex items-center gap-2">
          <Loader2 className="w-6 h-6 animate-spin" />
          <span>Carregando...</span>
        </div>
      </div>
    );
  }

  // First check if user is authenticated
  if (!user) {
    return <Navigate to="/auth" replace />;
  }

  // Then check if user has proper permissions
  if (!profile || (profile.user_type !== 'ai_center' && profile.system_role !== 'admin')) {
    return <Navigate to="/" replace />;
  }

  return <>{children}</>;
}