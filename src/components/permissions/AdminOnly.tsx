import { ReactNode } from 'react';
import { useSecureAuth } from '@/hooks/useSecureAuth';

interface AdminOnlyProps {
  children: ReactNode;
  fallback?: ReactNode;
}

export default function AdminOnly({ children, fallback = null }: AdminOnlyProps) {
  const { isAdmin } = useSecureAuth();

  if (!isAdmin()) {
    return <>{fallback}</>;
  }

  return <>{children}</>;
}
