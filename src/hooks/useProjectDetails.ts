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
    agentes_ia?: string[];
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

      // Fetch project stages to get associated agents
      const { data: stagesData } = await supabase
        .from('project_stages')
        .select('agentes_ia')
        .eq('project_id', projectId);

      // Fetch agents that have documents for this project
      const { data: agentDocsData, error: agentDocsError } = await supabase
        .from('agent_documents')
        .select(`
          agent_id,
          status,
          created_at
        `)
        .eq('project_id', projectId)
        .order('created_at', { ascending: false });

      if (agentDocsError) {
        console.error('Error fetching agent documents:', agentDocsError);
      }

      // Get unique agent names from stages
      const stageAgentNames = new Set<string>();
      (stagesData || []).forEach((stage: any) => {
        (stage.agentes_ia || []).forEach((agentName: string) => {
          stageAgentNames.add(agentName);
        });
      });

      // Get unique agent IDs from documents
      const docAgentIds = new Set<string>();
      (agentDocsData || []).forEach((doc: any) => {
        docAgentIds.add(doc.agent_id);
      });

      // Fetch only agents that are in stages or have documents
      let query = supabase
        .from('agents')
        .select('*')
        .eq('status', 'available');

      // Build filter conditions
      const conditions: string[] = [];
      
      if (stageAgentNames.size > 0) {
        conditions.push(`name.in.(${Array.from(stageAgentNames).map(n => `"${n}"`).join(',')})`);
      }
      
      if (docAgentIds.size > 0) {
        conditions.push(`id.in.(${Array.from(docAgentIds).join(',')})`);
      }

      // Only fetch if there are conditions (agents in stages or with documents)
      let projectAgentsData: any[] = [];
      let projectAgentsError = null;
      
      if (conditions.length > 0) {
        const result = await query.or(conditions.join(','));
        projectAgentsData = result.data || [];
        projectAgentsError = result.error;
      }

      if (projectAgentsError) {
        console.error('Error fetching project agents:', projectAgentsError);
      }

      // Create a map of agent documents to get the latest status for each agent
      const docsMap = new Map();
      (agentDocsData || []).forEach((doc: any) => {
        if (!docsMap.has(doc.agent_id)) {
          docsMap.set(doc.agent_id, {
            status: doc.status,
            last_activity: doc.created_at,
            results_generated: 1
          });
        }
      });

      // Transform project-specific agents into ProjectAgent format
      const projectAgents = (projectAgentsData || []).map((agent: any) => {
        const docData = docsMap.get(agent.id);
        return {
          id: `project_agent_${agent.id}`,
          agent_id: agent.id,
          status: docData?.status || 'available',
          progress_percentage: docData?.status === 'generated' ? 100 : 0,
          last_activity: docData?.last_activity || agent.created_at,
          results_generated: docData?.results_generated || 0,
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