import { ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { useUserProfile } from '@/hooks/useUserProfile';

interface AICenterRouteProps {
  children: ReactNode;
}

export default function AICenterRoute({ children }: AICenterRouteProps) {
  const { profile, loading } = useUserProfile();

  if (loading) {
    return <div>Carregando...</div>;
  }

  if (!profile || (profile.user_type !== 'ai_center' && profile.system_role !== 'admin')) {
    return <Navigate to="/" replace />;
  }

  return <>{children}</>;
}