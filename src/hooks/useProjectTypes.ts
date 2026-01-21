import { useState, useEffect } from 'react';
import { projectTypeService, type ProjectType } from '@/lib/services/projectTypeService';
import { toast } from 'sonner';

export function useProjectTypes() {
  const [projectTypes, setProjectTypes] = useState<ProjectType[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const loadProjectTypes = async () => {
    try {
      setIsLoading(true);
      const data = await projectTypeService.getProjectTypes();
      setProjectTypes(data);
    } catch (error) {
      console.error('Error loading project types:', error);
      toast.error('Failed to load project types');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadProjectTypes();
  }, []);

  return {
    projectTypes,
    isLoading,
    refreshProjectTypes: loadProjectTypes
  };
}
