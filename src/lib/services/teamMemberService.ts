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

const processMembers = (data: Array<{ display_name: string | null; email: string }>): TeamMemberSuggestion[] => {
  // Filter out entries with null display_name and convert to expected format
  return data
    .filter(member => member.display_name && member.email)
    .map(member => ({
      nome: member.display_name!,
      email: member.email,
      frequency: 1 // For profiles, we don't track frequency like we did with project_team_members
    }))
    .sort((a, b) => a.nome.localeCompare(b.nome)); // Sort alphabetically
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
        .from('profiles')
        .select('display_name, email')
        .or(`display_name.ilike.%${query}%,email.ilike.%${query}%`)
        .not('display_name', 'is', null)
        .not('email', 'is', null)
        .limit(10)
        .abortSignal(requestSignal);

      if (error) {
        console.error('Error searching profiles:', error);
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
      .from('profiles')
      .select('display_name, email')
      .not('display_name', 'is', null)
      .not('email', 'is', null);

    if (error) {
      console.error('Error fetching profiles:', error);
      return [];
    }

    return processMembers(data || []);
  },

  // Clear cache method
  clearCache() {
    searchCache.clear();
  }
};