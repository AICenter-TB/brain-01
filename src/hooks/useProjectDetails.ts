import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';

export interface Agent {
  id: string;
  name: string;
  description?: string;
  category: string;
  status: string;
  capabilities: string[];
  color: string;
  icon: string;
  icone_url?: string | null;
}

export interface ProjectAgent {
  id: string;
  agent_id: string;
  status: string;
  progress_percentage: number;
  last_activity: string;
  results_generated: number;
  agent: Agent;
}

export interface ProjectDetails {
  id: string;
  nome: string;
  descricao?: string;
  cliente?: string;
  tipo_projeto?: string;
  status: string;
  user_id: string;
  created_at: string;
  updated_at: string;
  team_members: Array<{
    id: string;
    nome: string;
    email: string;
    cargo: string;
    papel: string;
  }>;
  stages: Array<{
    id: string;
    nome: string;
    ordem: number;
    inicio: string;
    fim_previsto: string;
    descricao?: string;
    responsavel_email?: string;
  }>;
  objectives: Array<{
    id: string;
    objetivo: string;
  }>;
  scope_areas: Array<{
    id: string;
    area: string;
  }>;
  priorities: Array<{
    id: string;
    prioridade: string;
  }>;
  preferences: Array<{
    id: string;
    estilo_comunicacao: string;
  }>;
  project_agents: ProjectAgent[];
  documents: Array<{
    id: number;
    content: string;
    document_type: string;
    metadata: any;
    created_at: string;
  }>;
  project_actions: Array<{
    id: string;
    title: string;
    description: string;
    priority: string;
    status: string;
    required_info: string[];
    estimated_duration: string;
    external_research_type: string;
    agent_id: string;
    agents: {
      id: string;
      name: string;
      description?: string;
      category: string;
      prompt?: string;
    };
  }>;
}

export function useProjectDetails(projectId: string) {
  const [project, setProject] = useState<ProjectDetails | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const { user } = useAuth();

  const fetchProjectDetails = async () => {
    if (!user || !projectId) return;

    try {
      setIsLoading(true);
      setError(null);

      // Fetch project with all related data
      const { data: projectData, error: projectError } = await supabase
        .from('projects')
        .select(`
          *,
          project_team_members(*),
          project_stages(*),
          project_objectives(*),
          project_scope_areas(*),
          project_priorities(*),
          project_preferences(*),
          documents(*)
        `)
        .eq('id', projectId)
        .eq('user_id', user.id)
        .single();

      if (projectError) throw projectError;

      // Fetch all available agents
      const { data: allAgentsData, error: allAgentsError } = await supabase
        .from('agents')
        .select('*')
        .eq('status', 'available')
        .order('category', { ascending: true });

      if (allAgentsError) {
        console.error('Error fetching agents:', allAgentsError);
      }

      // Fetch agents that have responses for this project to show their status
      const { data: agentResponsesData, error: agentResponsesError } = await supabase
        .from('agent_responses')
        .select(`
          agent_id,
          status,
          created_at
        `)
        .eq('project_id', projectId)
        .order('created_at', { ascending: false });

      if (agentResponsesError) {
        console.error('Error fetching agent responses:', agentResponsesError);
      }

      // Create a map of agent responses to get the latest status for each agent
      const responseMap = new Map();
      (agentResponsesData || []).forEach((response: any) => {
        if (!responseMap.has(response.agent_id)) {
          responseMap.set(response.agent_id, {
            status: response.status,
            last_activity: response.created_at,
            results_generated: 1
          });
        }
      });

      // Transform all agents into ProjectAgent format
      const projectAgents = (allAgentsData || []).map((agent: any) => {
        const responseData = responseMap.get(agent.id);
        return {
          id: `project_agent_${agent.id}`,
          agent_id: agent.id,
          status: responseData?.status || 'available',
          progress_percentage: responseData?.status === 'generated' ? 100 : 0,
          last_activity: responseData?.last_activity || agent.created_at,
          results_generated: responseData?.results_generated || 0,
          agent: {
            id: agent.id,
            name: agent.name,
            description: agent.description || '',
            category: agent.category,
            status: agent.status,
            capabilities: agent.capabilities || [],
            color: agent.color || '#6366f1',
            icon: agent.icon || 'brain',
            icone_url: agent.icone_url
          }
        };
      });

      if (projectData) {
        const transformedProject: ProjectDetails = {
          ...projectData,
          team_members: projectData.project_team_members || [],
          stages: (projectData.project_stages || []).sort((a: any, b: any) => a.ordem - b.ordem),
          objectives: projectData.project_objectives || [],
          scope_areas: projectData.project_scope_areas || [],
          priorities: projectData.project_priorities || [],
          preferences: projectData.project_preferences || [],
          project_agents: projectAgents,
          documents: projectData.documents || [],
          project_actions: []
        };

        setProject(transformedProject);
      }
    } catch (err) {
      console.error('Error fetching project details:', err);
      setError(err instanceof Error ? err.message : 'Error loading project details');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchProjectDetails();
  }, [user, projectId]);

  return {
    project,
    isLoading,
    error,
    refetch: fetchProjectDetails
  };
}