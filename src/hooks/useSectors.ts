import { useState, useEffect } from 'react';
import { sectorService, type Sector } from '@/lib/services/sectorService';
import { toast } from 'sonner';

export function useSectors() {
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

  useEffect(() => {
    loadSectors();
  }, []);

  return {
    sectors,
    isLoading,
    refreshSectors: loadSectors
  };
}
