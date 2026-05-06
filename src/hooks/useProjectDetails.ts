import { useQuery } from '@tanstack/react-query';
import { secureClient } from '@/lib/secureClient';
import { useSecureAuth } from '@/hooks/useSecureAuth';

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

export interface ProjectDeliverable {
  id: string;
  name: string;
  description?: string;
  color?: string;
  icon?: string;
  icon_url?: string;
  order: number;
  methodology_id?: string;
  status?: 'not_started' | 'in_progress' | 'completed' | 'delayed' | 'blocked';
  due_date?: string;
  completion_percentage?: number;
  assignee_ids?: string[];
  project_tasks: ProjectTask[];
}

export interface ProjectTask {
  id: string;
  name: string;
  description?: string;
  status: 'not_started' | 'in_progress' | 'completed' | 'delayed' | 'blocked';
  assignee_id?: string;
  assignee_ids?: string[];
  is_plus: boolean;
  is_external?: boolean;
  color?: string;
  icon?: string;
  start_date?: string;
  end_date?: string;
  estimated_time?: string;
  order: number;
  template_agent_id?: string;
  scoring_value?: number | null;
  scoring_criteria?: string | null;
  scoring_weight?: number | null;
  deliverable_id?: string | null;
}

// Free tasks = tasks not assigned to any deliverable
export type FreeTask = ProjectTask;

export interface ProjectMethodology {
  id: string;
  methodology_id: string;
  methodologies: {
    id: string;
    name: string;
    description?: string;
    icon?: string;
    icon_url?: string;
    color?: string;
  };
}

export interface ProjectDetails {
  id: string;
  nome: string;
  descricao?: string;
  cliente?: string;
  tipo_projeto?: string;
  status: string;
  user_id: string;
  pm_po_id?: string | null;
  created_at: string;
  updated_at: string;
  team_members: Array<{
    id: string;
    nome: string;
    email: string;
    cargo: string;
    papel: string;
    foto_perfil?: string | null;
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
    status?: string;
    completed_at?: string;
    completion_percentage?: number;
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
  deliverables: ProjectDeliverable[];
  freeTasks: ProjectTask[];
  methodologies: ProjectMethodology[];
}

export function useProjectDetails(projectId: string) {
  const { userId } = useSecureAuth();

  const fetchProjectDetails = async (): Promise<ProjectDetails> => {
    if (!userId || !projectId) {
      throw new Error('User or project ID not available');
    }

    // Verificar se o usuário tem acesso ao projeto (owner ou via project_roles)
    const { data: roleData } = await secureClient
      .from('project_roles')
      .select('id')
      .eq('project_id', projectId)
      .eq('user_id', userId)
      .maybeSingle()
      .execute();

    // Fetch project with all related data
    const { data: projectData, error: projectError } = await secureClient
      .from('projects')
      .select(`
        *,
        project_team_members(*),
        project_stages(
          id,
          nome,
          descricao,
          ordem,
          inicio,
          fim_previsto,
          responsavel_email,
          agentes_ia,
          status,
          completed_at,
          completion_percentage
        ),
        project_objectives(*),
        project_scope_areas(*),
        project_priorities(*),
        project_preferences(*),
        documents(*),
        project_methodologies(
          id,
          methodology_id,
          methodologies(id, name, description, icon, icon_url, color)
        ),
        project_deliverables(
          id, name, description, color, icon, icon_url, order, methodology_id, status, due_date, completion_percentage,
          project_tasks!project_tasks_deliverable_id_fkey(id, name, description, status, assignee_id, is_plus, is_external, color, icon, start_date, end_date, estimated_time, "order", template_agent_id, scoring_value, scoring_criteria, scoring_weight, deliverable_id)
        )
      `)
      .eq('id', projectId)
      .maybeSingle()
      .execute();

    if (projectError) throw projectError;
    
    // Se não encontrou o projeto ou usuário não tem acesso
    if (!projectData) {
      throw new Error('Projeto não encontrado ou você não tem permissão para acessá-lo');
    }

    // Fetch agents that have documents for this project (for "Agents Utilized")
    const { data: agentDocsData, error: agentDocsError } = await secureClient
      .from('agent_documents')
      .select(`
        agent_id,
        status,
        created_at
      `)
      .eq('project_id', projectId)
      .order('created_at', { ascending: false })
      .execute();

    if (agentDocsError) {
      console.error('Error fetching agent documents:', agentDocsError);
    }

    // Get unique agent IDs from documents (only agents that actually ran)
    const docAgentIds = new Set<string>();
    (agentDocsData || []).forEach((doc: any) => {
      docAgentIds.add(doc.agent_id);
    });

    // Fetch only agents that have generated documents
    let projectAgentsData: any[] = [];
    let projectAgentsError = null;

    if (docAgentIds.size > 0) {
      const result = await secureClient
        .from('agents')
        .select('*')
        .in('id', Array.from(docAgentIds))
        .eq('status', 'available')
        .execute();
      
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

    // Fetch deliverable assignees
    const deliverableIds = (projectData.project_deliverables || []).map((d: any) => d.id);
    let deliverableAssigneesMap = new Map<string, string[]>();
    if (deliverableIds.length > 0) {
      const { data: delAssignees } = await secureClient
        .from('project_deliverable_assignees')
        .select('deliverable_id, user_id')
        .in('deliverable_id', deliverableIds)
        .execute();
      (delAssignees || []).forEach((a: any) => {
        const existing = deliverableAssigneesMap.get(a.deliverable_id) || [];
        existing.push(a.user_id);
        deliverableAssigneesMap.set(a.deliverable_id, existing);
      });
    }

    // Fetch free tasks (tasks with no deliverable)
    const { data: freeTasksData } = await secureClient
      .from('project_tasks')
      .select('id, name, description, status, assignee_id, is_plus, is_external, color, icon, start_date, end_date, estimated_time, "order", template_agent_id, scoring_value, scoring_criteria, scoring_weight, deliverable_id')
      .eq('project_id', projectId)
      .is('deliverable_id', null)
      .order('order', { ascending: true })
      .execute();

    // Fetch task assignees (include free tasks)
    const allDeliverableTaskIds = (projectData.project_deliverables || []).flatMap((d: any) => (d.project_tasks || []).map((t: any) => t.id));
    const freeTaskIds = (freeTasksData || []).map((t: any) => t.id);
    const allTaskIds = [...allDeliverableTaskIds, ...freeTaskIds];
    let taskAssigneesMap = new Map<string, string[]>();
    if (allTaskIds.length > 0) {
      const { data: taskAssignees } = await secureClient
        .from('project_task_assignees')
        .select('task_id, user_id')
        .in('task_id', allTaskIds)
        .execute();
      (taskAssignees || []).forEach((a: any) => {
        const existing = taskAssigneesMap.get(a.task_id) || [];
        existing.push(a.user_id);
        taskAssigneesMap.set(a.task_id, existing);
      });
    }

    // Sort deliverables and their tasks, enrich with assignee arrays
    const deliverables = (projectData.project_deliverables || [])
      .sort((a: any, b: any) => (a.order || 0) - (b.order || 0))
      .map((d: any) => ({
        ...d,
        assignee_ids: deliverableAssigneesMap.get(d.id) || [],
        project_tasks: (d.project_tasks || [])
          .sort((a: any, b: any) => (a.order || 0) - (b.order || 0))
          .map((t: any) => ({
            ...t,
            assignee_ids: taskAssigneesMap.get(t.id) || [],
          }))
      }));

    // Enrich free tasks with assignee arrays
    const freeTasks: ProjectTask[] = (freeTasksData || []).map((t: any) => ({
      ...t,
      assignee_ids: taskAssigneesMap.get(t.id) || [],
    }));

    // Fetch profile photos for team members (defensive — never crash on bad data)
    const rawTeamMembers = projectData.project_team_members || [];
    let enrichedTeamMembers: any[] = [];
    try {
      if (rawTeamMembers.length > 0) {
        const emails = rawTeamMembers.map((m: any) => m?.email).filter(Boolean);
        if (emails.length > 0) {
          const { data: profilesData } = await secureClient
            .from('profiles')
            .select('id, email, foto_perfil, display_name')
            .in('email', emails)
            .execute();
          
          const profileMap = new Map<string, any>();
          (profilesData || []).forEach((p: any) => {
            if (p?.email) profileMap.set(p.email.toLowerCase(), p);
          });
          
          enrichedTeamMembers = rawTeamMembers
            .filter((m: any) => m && typeof m === 'object')
            .map((m: any) => {
              const profile = m.email ? profileMap.get(m.email.toLowerCase()) : null;
              return {
                ...m,
                profile_id: profile?.id || null,
                foto_perfil: profile?.foto_perfil || null,
                nome: m.nome || profile?.display_name || m.email || 'Unknown'
              };
            });
        } else {
          enrichedTeamMembers = rawTeamMembers
            .filter((m: any) => m && typeof m === 'object')
            .map((m: any) => ({ ...m, nome: m.nome || m.email || 'Unknown' }));
        }
      }
    } catch (profileError) {
      console.error('Error enriching team members (non-critical):', profileError);
      enrichedTeamMembers = rawTeamMembers
        .filter((m: any) => m && typeof m === 'object')
        .map((m: any) => ({ ...m, nome: m.nome || m.email || 'Unknown' }));
    }

    const transformedProject: ProjectDetails = {
      ...projectData,
      team_members: enrichedTeamMembers,
      stages: (projectData.project_stages || []).sort((a: any, b: any) => a.ordem - b.ordem),
      objectives: projectData.project_objectives || [],
      scope_areas: projectData.project_scope_areas || [],
      priorities: projectData.project_priorities || [],
      preferences: projectData.project_preferences || [],
      project_agents: projectAgents,
      documents: projectData.documents || [],
      project_actions: [],
      deliverables,
      freeTasks,
      methodologies: projectData.project_methodologies || []
    };

    return transformedProject;
  };

  const { data: project, isLoading, error, refetch } = useQuery({
    queryKey: ['project-details', projectId, userId],
    queryFn: fetchProjectDetails,
    enabled: !!userId && !!projectId,
    staleTime: 5 * 60 * 1000, // Cache por 5 minutos
    gcTime: 10 * 60 * 1000, // Garbage collection após 10 minutos
    retry: 1,
  });

  return {
    project: project || null,
    isLoading,
    error: error ? (error as Error).message : null,
    refetch
  };
}
