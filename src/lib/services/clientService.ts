/**
 * clientService - Serviço para gerenciamento de clientes
 * 
 * ARQUITETURA HÍBRIDA: Tenta usar settings-api primeiro,
 * com fallback para acesso direto via Supabase client.
 */

import { supabase } from "@/integrations/supabase/client";
import { entityApi, isSecureModeEnabled } from "@/lib/secureClient";

export interface Client {
  id: string;
  name: string;
  is_default: boolean;
  created_at: string;
  updated_at: string;
}

export const clientService = {
  async getClients(): Promise<Client[]> {
    // Tentar modo seguro primeiro (via settings-api)
    if (isSecureModeEnabled()) {
      try {
        // A API retorna { success: true, clients: [...] } diretamente
        const response = await fetch(
          'https://dmlbkuaohfxhresubrgo.supabase.co/functions/v1/settings-api',
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-opaque-token': localStorage.getItem('brainLink_opaque_token') || '',
              'x-csrf-token': localStorage.getItem('brainLink_csrf_token') || '',
            },
            body: JSON.stringify({ action: 'listar', entity: 'clients' }),
          }
        );
        
        const result = await response.json();
        
        if (result.success && result.clients) {
          return result.clients;
        }
      } catch (error) {
        console.warn('settings-api failed, falling back to direct access:', error);
      }
    }
    
    // Fallback: acesso direto (funciona com sessão nativa)
    const { data, error } = await supabase
      .from('clients')
      .select('*')
      .order('is_default', { ascending: false })
      .order('name', { ascending: true });

    if (error) {
      console.error('Error fetching clients:', error);
      throw error;
    }

    return data || [];
  },

  async createClient(name: string): Promise<Client> {
    // Tentar modo seguro primeiro (via settings-api)
    if (isSecureModeEnabled()) {
      try {
        const result = await entityApi.call<{ item: Client }>('settings-api', 'criar', {
          entity: 'clients',
          name: name.trim(),
        });
        
        if (result.data?.item) {
          return result.data.item;
        }
      } catch (error) {
        console.warn('settings-api create failed, falling back to direct access:', error);
      }
    }
    
    // Fallback: acesso direto (funciona com sessão nativa + RLS)
    const { data, error } = await supabase
      .from('clients')
      .insert({
        name: name.trim(),
        is_default: false
      })
      .select()
      .single();

    if (error) {
      console.error('Error creating client:', error);
      throw error;
    }

    return data;
  },

  async deleteClient(id: string): Promise<void> {
    // Modo seguro: usar settings-api
    if (isSecureModeEnabled()) {
      const result = await entityApi.call('settings-api', 'deletar', {
        entity: 'clients',
        id,
      });
      
      if (result.error) {
        console.error('Error deleting client via API:', result.error);
        throw new Error(result.error?.message || 'Erro ao deletar cliente');
      }
      
      return;
    }
    
    // Fallback: acesso direto (modo legado)
    const { error } = await supabase
      .from('clients')
      .delete()
      .eq('id', id);

    if (error) {
      console.error('Error deleting client:', error);
      throw error;
    }
  }
};
