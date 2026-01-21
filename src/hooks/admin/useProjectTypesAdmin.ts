import { useState, useEffect } from 'react';
import { projectTypeService, type ProjectType } from '@/lib/services/projectTypeService';
import { toast } from 'sonner';

/**
 * Admin hook with full CRUD operations for managing project types
 */
export function useProjectTypesAdmin() {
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

  const createProjectType = async (name: string, description?: string): Promise<ProjectType | null> => {
    try {
      const newType = await projectTypeService.createProjectType(name, description);
      toast.success('Project type created successfully');
      await loadProjectTypes();
      return newType;
    } catch (error) {
      console.error('Error creating project type:', error);
      toast.error('Failed to create project type');
      return null;
    }
  };

  const updateProjectType = async (id: string, name: string, description?: string): Promise<boolean> => {
    try {
      await projectTypeService.updateProjectType(id, name, description);
      toast.success('Project type updated successfully');
      await loadProjectTypes();
      return true;
    } catch (error) {
      console.error('Error updating project type:', error);
      toast.error('Failed to update project type');
      return false;
    }
  };

  const deleteProjectType = async (id: string): Promise<boolean> => {
    try {
      await projectTypeService.deleteProjectType(id);
      toast.success('Project type deleted successfully');
      await loadProjectTypes();
      return true;
    } catch (error) {
      console.error('Error deleting project type:', error);
      toast.error('Failed to delete project type');
      return false;
    }
  };

  useEffect(() => {
    loadProjectTypes();
  }, []);

  return {
    projectTypes,
    isLoading,
    createProjectType,
    updateProjectType,
    deleteProjectType,
    refreshProjectTypes: loadProjectTypes
  };
}
