/**
 * sectorService - Serviço para gerenciamento de setores
 * 
 * ARQUITETURA HÍBRIDA: Tenta usar settings-api primeiro,
 * com fallback para acesso direto via Supabase client.
 */

import { supabase } from "@/integrations/supabase/client";
import { entityApi, isSecureModeEnabled } from "@/lib/secureClient";

export interface Sector {
  id: string;
  name: string;
  description?: string;
  is_default: boolean;
  created_at: string;
  updated_at: string;
}

export const sectorService = {
  async getSectors(): Promise<Sector[]> {
    // Sempre tentar fallback direto primeiro - é mais confiável
    // O modo seguro via settings-api tem problemas com JWT expired
    try {
      const { data, error } = await supabase
        .from('sectors')
        .select('*')
        .order('is_default', { ascending: false })
        .order('name', { ascending: true });

      if (!error && data) {
        return data;
      }
      
      // Se falhou, log mas tenta a API segura como último recurso
      console.warn('Direct access failed, trying settings-api:', error?.message);
    } catch (directError) {
      console.warn('Direct access exception:', directError);
    }
    
    // Fallback para settings-api (modo seguro)
    if (isSecureModeEnabled()) {
      try {
        const response = await fetch(
          'https://dmlbkuaohfxhresubrgo.supabase.co/functions/v1/settings-api',
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-opaque-token': localStorage.getItem('brainLink_opaque_token') || '',
              'x-csrf-token': localStorage.getItem('brainLink_csrf_token') || '',
            },
            body: JSON.stringify({ action: 'listar', entity: 'sectors' }),
          }
        );
        
        const result = await response.json();
        
        if (result.success && result.sectors) {
          return result.sectors;
        }
      } catch (apiError) {
        console.error('settings-api also failed:', apiError);
      }
    }
    
    // Retorna array vazio se ambos falharem
    console.error('Both sector fetching methods failed');
    return [];
  },

  async createSector(name: string, description?: string): Promise<Sector> {
    // Tentar modo seguro primeiro (via settings-api)
    if (isSecureModeEnabled()) {
      try {
        const result = await entityApi.call<{ item: Sector }>('settings-api', 'criar', {
          entity: 'sectors',
          name: name.trim(),
          description: description?.trim(),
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
      .from('sectors')
      .insert({
        name: name.trim(),
        description: description?.trim(),
        is_default: false
      })
      .select()
      .single();

    if (error) {
      console.error('Error creating sector:', error);
      throw error;
    }

    return data;
  },

  async updateSector(id: string, name: string, description?: string): Promise<Sector> {
    // Modo seguro: usar settings-api
    if (isSecureModeEnabled()) {
      const result = await entityApi.call<{ item: Sector }>('settings-api', 'atualizar', {
        entity: 'sectors',
        id,
        name: name.trim(),
        description: description?.trim(),
      });
      
      if (result.error || !result.data?.item) {
        console.error('Error updating sector via API:', result.error);
        throw new Error(result.error?.message || 'Erro ao atualizar setor');
      }
      
      return result.data.item;
    }
    
    // Fallback: acesso direto (modo legado)
    const { data, error } = await supabase
      .from('sectors')
      .update({
        name: name.trim(),
        description: description?.trim(),
        updated_at: new Date().toISOString()
      })
      .eq('id', id)
      .select()
      .single();

    if (error) {
      console.error('Error updating sector:', error);
      throw error;
    }

    return data;
  },

  async deleteSector(id: string): Promise<void> {
    // Modo seguro: usar settings-api
    if (isSecureModeEnabled()) {
      const result = await entityApi.call('settings-api', 'deletar', {
        entity: 'sectors',
        id,
      });
      
      if (result.error) {
        console.error('Error deleting sector via API:', result.error);
        throw new Error(result.error?.message || 'Erro ao deletar setor');
      }
      
      return;
    }
    
    // Fallback: acesso direto (modo legado)
    const { error } = await supabase
      .from('sectors')
      .delete()
      .eq('id', id);

    if (error) {
      console.error('Error deleting sector:', error);
      throw error;
    }
  }
};
