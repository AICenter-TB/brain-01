import { supabase } from "@/integrations/supabase/client";

export interface ProjectType {
  id: string;
  name: string;
  description?: string;
  user_id?: string;
  is_default: boolean;
  created_at: string;
  updated_at: string;
}

export const projectTypeService = {
  async getProjectTypes(): Promise<ProjectType[]> {
    const { data, error } = await supabase
      .from('project_types')
      .select('*')
      .order('is_default', { ascending: false })
      .order('name', { ascending: true });

    if (error) {
      console.error('Error fetching project types:', error);
      throw error;
    }

    return data || [];
  },

  async createProjectType(name: string, description?: string): Promise<ProjectType> {
    const { data: { user } } = await supabase.auth.getUser();
    
    if (!user) {
      throw new Error('User not authenticated');
    }

    const { data, error } = await supabase
      .from('project_types')
      .insert({
        name: name.trim(),
        description: description?.trim(),
        user_id: user.id,
        is_default: false
      })
      .select()
      .single();

    if (error) {
      console.error('Error creating project type:', error);
      throw error;
    }

    return data;
  },

  async updateProjectType(id: string, name: string, description?: string): Promise<ProjectType> {
    const { data, error } = await supabase
      .from('project_types')
      .update({
        name: name.trim(),
        description: description?.trim(),
        updated_at: new Date().toISOString()
      })
      .eq('id', id)
      .select()
      .single();

    if (error) {
      console.error('Error updating project type:', error);
      throw error;
    }

    return data;
  },

  async deleteProjectType(id: string): Promise<void> {
    const { error } = await supabase
      .from('project_types')
      .delete()
      .eq('id', id);

    if (error) {
      console.error('Error deleting project type:', error);
      throw error;
    }
  }
};
