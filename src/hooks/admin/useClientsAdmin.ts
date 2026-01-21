import { useState, useEffect } from 'react';
import { clientService, type Client } from '@/lib/services/clientService';
import { toast } from 'sonner';

/**
 * Admin hook with full CRUD operations for managing clients
 */
export function useClientsAdmin() {
  const [clients, setClients] = useState<Client[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const loadClients = async () => {
    try {
      setIsLoading(true);
      const data = await clientService.getClients();
      setClients(data);
    } catch (error) {
      console.error('Error loading clients:', error);
      toast.error('Failed to load clients');
    } finally {
      setIsLoading(false);
    }
  };

  const createClient = async (name: string): Promise<Client | null> => {
    try {
      const newClient = await clientService.createClient(name);
      toast.success('Client created successfully');
      await loadClients();
      return newClient;
    } catch (error) {
      console.error('Error creating client:', error);
      toast.error('Failed to create client');
      return null;
    }
  };

  const deleteClient = async (id: string): Promise<boolean> => {
    try {
      await clientService.deleteClient(id);
      toast.success('Client deleted successfully');
      await loadClients();
      return true;
    } catch (error) {
      console.error('Error deleting client:', error);
      toast.error('Failed to delete client');
      return false;
    }
  };

  useEffect(() => {
    loadClients();
  }, []);

  return {
    clients,
    isLoading,
    createClient,
    deleteClient,
    refreshClients: loadClients
  };
}
