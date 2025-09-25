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

      // Fetch agents that have responses for this project
      const { data: agentResponsesData, error: agentResponsesError } = await supabase
        .from('agent_responses')
        .select(`
          agent_id,
          status,
          created_at,
          agents(id, name, description, category)
        `)
        .eq('project_id', projectId)
        .order('created_at', { ascending: false });

      if (agentResponsesError) {
        console.error('Error fetching agent responses:', agentResponsesError);
      }

      // Group agent responses by agent_id and get the latest status
      const agentMap = new Map();
      (agentResponsesData || []).forEach((response: any) => {
        if (!agentMap.has(response.agent_id)) {
          agentMap.set(response.agent_id, {
            id: response.agent_id,
            agent_id: response.agent_id,
            status: response.status,
            progress_percentage: response.status === 'generated' ? 100 : 0,
            last_activity: response.created_at,
            results_generated: 1,
            agent: {
              id: response.agents.id,
              name: response.agents.name,
              description: response.agents.description || '',
              category: response.agents.category,
              status: response.status,
              capabilities: [],
              color: '',
              icon: ''
            }
          });
        }
      });

      const projectAgents = Array.from(agentMap.values());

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