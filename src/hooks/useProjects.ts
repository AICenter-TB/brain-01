import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';

export interface Project {
  id: string;
  nome: string;
  descricao?: string;
  cliente?: string;
  tipo_projeto?: string;
  status: string;
  user_id: string;
  created_at: string;
  updated_at: string;
  // Campos calculados baseados nas stages
  progress?: number;
  stage?: string;
  team_count?: number;
  last_activity?: string;
}

export interface ProjectWithDetails extends Project {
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
  }>;
}

export function useProjects() {
  const [projects, setProjects] = useState<ProjectWithDetails[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const { user, userRoles } = useAuth();

  const fetchProjects = async () => {
    if (!user) {
      console.log('[useProjects] No user found');
      return;
    }

    console.log('[useProjects] User:', user.id);
    console.log('[useProjects] User Roles:', userRoles);

    try {
      setIsLoading(true);
      setError(null);

      // RLS policies handle access control - no need for manual filtering
      const { data: projectsData, error: projectsError } = await supabase
        .from('projects')
        .select(`
          *,
          project_team_members:project_team_members(*),
          project_stages:project_stages(*)
        `)
        .order('updated_at', { ascending: false });

      console.log('[useProjects] Query result:', projectsData?.length || 0, 'projects');
      if (projectsError) {
        console.error('[useProjects] Query error:', projectsError);
        throw projectsError;
      }

      // Buscar stage completion requests aprovados para todos os projetos
      const { data: completionRequests } = await supabase
        .from('stage_completion_requests')
        .select('stage_id, status')
        .eq('status', 'approved');

      const approvedStageIds = new Set(
        completionRequests?.map(req => req.stage_id) || []
      );

      // Calcular dados derivados para cada projeto
      const projectsWithDetails: ProjectWithDetails[] = (projectsData || []).map(project => {
        const stages = (project.project_stages || []).sort((a: any, b: any) => a.ordem - b.ordem);
        const teamMembers = project.project_team_members || [];
        
        // Calcular progresso baseado nos stage_completion_requests aprovados
        let progress = 0;
        const now = new Date();
        
        if (stages.length > 0) {
          const completedStages = stages.filter((stage: any) => 
            approvedStageIds.has(stage.id)
          );
          progress = Math.round((completedStages.length / stages.length) * 100);
        }

        // Determinar stage atual
        const currentStage = stages.find((stage: any) => {
          const startDate = new Date(stage.inicio);
          const endDate = new Date(stage.fim_previsto);
          return startDate <= now && now <= endDate;
        });

        return {
          ...project,
          team_members: teamMembers,
          stages: stages,
          progress,
          stage: currentStage?.nome || stages[0]?.nome || 'Planejamento',
          team_count: teamMembers.length,
          last_activity: project.updated_at
        };
      });

      setProjects(projectsWithDetails);
    } catch (err) {
      console.error('Error fetching projects:', err);
      setError(err instanceof Error ? err.message : 'Erro ao carregar projetos');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchProjects();

    // Subscribe to real-time updates
    const channel = supabase
      .channel('projects_changes')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'projects'
        },
        () => {
          fetchProjects(); // Refetch quando houver mudanças
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [user]); // Removed userRoles dependency to prevent unnecessary refetches

  return {
    projects,
    isLoading,
    error,
    refetch: fetchProjects
  };
}