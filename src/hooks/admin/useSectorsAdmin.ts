import { useState, useEffect } from 'react';
import { sectorService, type Sector } from '@/lib/services/sectorService';
import { toast } from 'sonner';

/**
 * Admin hook with full CRUD operations for managing sectors
 */
export function useSectorsAdmin() {
  const [sectors, setSectors] = useState<Sector[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const loadSectors = async () => {
    try {
      setIsLoading(true);
      const data = await sectorService.getSectors();
      setSectors(data);
    } catch (error) {
      console.error('Error loading sectors:', error);
      toast.error('Failed to load sectors');
    } finally {
      setIsLoading(false);
    }
  };

  const createSector = async (name: string, description?: string): Promise<Sector | null> => {
    try {
      const newSector = await sectorService.createSector(name, description);
      toast.success('Sector created successfully');
      await loadSectors();
      return newSector;
    } catch (error) {
      console.error('Error creating sector:', error);
      toast.error('Failed to create sector');
      return null;
    }
  };

  const updateSector = async (id: string, name: string, description?: string): Promise<boolean> => {
    try {
      await sectorService.updateSector(id, name, description);
      toast.success('Sector updated successfully');
      await loadSectors();
      return true;
    } catch (error) {
      console.error('Error updating sector:', error);
      toast.error('Failed to update sector');
      return false;
    }
  };

  const deleteSector = async (id: string): Promise<boolean> => {
    try {
      await sectorService.deleteSector(id);
      toast.success('Sector deleted successfully');
      await loadSectors();
      return true;
    } catch (error) {
      console.error('Error deleting sector:', error);
      toast.error('Failed to delete sector');
      return false;
    }
  };

  useEffect(() => {
    loadSectors();
  }, []);

  return {
    sectors,
    isLoading,
    createSector,
    updateSector,
    deleteSector,
    refreshSectors: loadSectors
  };
}
