import { supabase } from "@/integrations/supabase/client";

export interface Sector {
  id: string;
  name: string;
  description?: string;
  user_id?: string;
  is_default: boolean;
  created_at: string;
  updated_at: string;
}

export const sectorService = {
  async getSectors(): Promise<Sector[]> {
    const { data, error } = await supabase
      .from('sectors')
      .select('*')
      .order('is_default', { ascending: false })
      .order('name', { ascending: true });

    if (error) {
      console.error('Error fetching sectors:', error);
      throw error;
    }

    return data || [];
  },

  async createSector(name: string, description?: string): Promise<Sector> {
    const { data: { user } } = await supabase.auth.getUser();
    
    if (!user) {
      throw new Error('User not authenticated');
    }

    const { data, error } = await supabase
      .from('sectors')
      .insert({
        name: name.trim(),
        description: description?.trim(),
        user_id: user.id,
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
