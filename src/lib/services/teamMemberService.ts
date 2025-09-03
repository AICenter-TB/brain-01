import { supabase } from "@/integrations/supabase/client";

export interface TeamMemberSuggestion {
  nome: string;
  email: string;
  frequency: number; // How many times this person appears in projects
}

export const teamMemberService = {
  async searchTeamMembers(query: string): Promise<TeamMemberSuggestion[]> {
    if (!query || query.length < 2) {
      return [];
    }

    const { data, error } = await supabase
      .from('project_team_members')
      .select('nome, email')
      .or(`nome.ilike.%${query}%,email.ilike.%${query}%`)
      .limit(10);

    if (error) {
      console.error('Error searching team members:', error);
      return [];
    }

    // Group by email and count frequency
    const memberMap = new Map<string, TeamMemberSuggestion>();
    
    data.forEach(member => {
      const key = member.email.toLowerCase();
      if (memberMap.has(key)) {
        const existing = memberMap.get(key)!;
        existing.frequency++;
      } else {
        memberMap.set(key, {
          nome: member.nome,
          email: member.email,
          frequency: 1
        });
      }
    });

    // Convert to array and sort by frequency (most used first)
    return Array.from(memberMap.values())
      .sort((a, b) => b.frequency - a.frequency);
  },

  async getUniqueTeamMembers(): Promise<TeamMemberSuggestion[]> {
    const { data, error } = await supabase
      .from('project_team_members')
      .select('nome, email');

    if (error) {
      console.error('Error fetching team members:', error);
      return [];
    }

    // Group by email and count frequency
    const memberMap = new Map<string, TeamMemberSuggestion>();
    
    data.forEach(member => {
      const key = member.email.toLowerCase();
      if (memberMap.has(key)) {
        const existing = memberMap.get(key)!;
        existing.frequency++;
      } else {
        memberMap.set(key, {
          nome: member.nome,
          email: member.email,
          frequency: 1
        });
      }
    });

    return Array.from(memberMap.values())
      .sort((a, b) => b.frequency - a.frequency);
  }
};