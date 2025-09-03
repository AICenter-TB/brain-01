import { supabase } from "@/integrations/supabase/client";

export interface TeamMemberSuggestion {
  nome: string;
  email: string;
  frequency: number; // How many times this person appears in projects
}

// Cache for search results
const searchCache = new Map<string, { data: TeamMemberSuggestion[], timestamp: number }>();
const CACHE_TTL = 5 * 60 * 1000; // 5 minutes

// Active request controller
let currentController: AbortController | null = null;

const processMembers = (data: Array<{ nome: string; email: string }>): TeamMemberSuggestion[] => {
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
};

export const teamMemberService = {
  async searchTeamMembers(query: string, signal?: AbortSignal): Promise<TeamMemberSuggestion[]> {
    if (!query || query.length < 2) {
      return [];
    }

    // Check cache first
    const cacheKey = query.toLowerCase();
    const cached = searchCache.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
      return cached.data;
    }

    // Cancel previous request if exists
    if (currentController) {
      currentController.abort();
    }

    // Create new controller for this request
    currentController = new AbortController();
    const requestSignal = signal || currentController.signal;

    try {
      const { data, error } = await supabase
        .from('project_team_members')
        .select('nome, email')
        .or(`nome.ilike.%${query}%,email.ilike.%${query}%`)
        .limit(10)
        .abortSignal(requestSignal);

      if (error) {
        console.error('Error searching team members:', error);
        return [];
      }

      const processedData = processMembers(data || []);
      
      // Cache results
      searchCache.set(cacheKey, { data: processedData, timestamp: Date.now() });
      
      return processedData;
    } catch (error: any) {
      if (error.name === 'AbortError') {
        return [];
      }
      console.error('Error searching team members:', error);
      return [];
    }
  },

  async getUniqueTeamMembers(): Promise<TeamMemberSuggestion[]> {
    const { data, error } = await supabase
      .from('project_team_members')
      .select('nome, email');

    if (error) {
      console.error('Error fetching team members:', error);
      return [];
    }

    return processMembers(data || []);
  },

  // Clear cache method
  clearCache() {
    searchCache.clear();
  }
};