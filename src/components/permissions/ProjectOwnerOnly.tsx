import { ReactNode } from 'react';
import { usePermissions } from '@/hooks/usePermissions';

interface ProjectOwnerOnlyProps {
  projectId: string;
  children: ReactNode;
  fallback?: ReactNode;
}

export default function ProjectOwnerOnly({ 
  projectId, 
  children, 
  fallback = null 
}: ProjectOwnerOnlyProps) {
  const { isProjectOwner } = usePermissions(projectId);

  if (!isProjectOwner()) {
    return <>{fallback}</>;
  }

  return <>{children}</>;
}