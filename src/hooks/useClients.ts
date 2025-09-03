import { useState, useEffect } from 'react';
import { clientService, type Client } from '@/lib/services/clientService';
import { useToast } from '@/hooks/use-toast';

export const useClients = () => {
  const [clients, setClients] = useState<Client[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const { toast } = useToast();

  const loadClients = async () => {
    try {
      setIsLoading(true);
      const clientsData = await clientService.getClients();
      setClients(clientsData);
    } catch (error) {
      console.error('Error loading clients:', error);
      toast({
        title: "Erro ao carregar clientes",
        description: "Não foi possível carregar a lista de clientes.",
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  const createClient = async (name: string): Promise<Client | null> => {
    try {
      const newClient = await clientService.createClient(name);
      setClients(prev => [...prev, newClient]);
      
      toast({
        title: "Cliente criado",
        description: `O cliente "${name}" foi criado com sucesso.`,
      });
      
      return newClient;
    } catch (error) {
      console.error('Error creating client:', error);
      toast({
        title: "Erro ao criar cliente",
        description: "Não foi possível criar o novo cliente.",
        variant: "destructive",
      });
      return null;
    }
  };

  const deleteClient = async (id: string) => {
    try {
      await clientService.deleteClient(id);
      setClients(prev => prev.filter(client => client.id !== id));
      
      toast({
        title: "Cliente removido",
        description: "Cliente removido com sucesso.",
      });
    } catch (error) {
      console.error('Error deleting client:', error);
      toast({
        title: "Erro ao remover cliente",
        description: "Não foi possível remover o cliente.",
        variant: "destructive",
      });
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
};