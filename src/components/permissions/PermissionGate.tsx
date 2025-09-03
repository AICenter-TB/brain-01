import { ReactNode } from 'react';
import { usePermissions, Permission } from '@/hooks/usePermissions';

interface PermissionGateProps {
  permission: Permission;
  projectId?: string;
  children: ReactNode;
  fallback?: ReactNode;
}

export default function PermissionGate({ 
  permission, 
  projectId, 
  children, 
  fallback = null 
}: PermissionGateProps) {
  const { hasPermission } = usePermissions(projectId);

  if (!hasPermission(permission)) {
    return <>{fallback}</>;
  }

  return <>{children}</>;
}