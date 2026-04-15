import { useState, useEffect, useCallback } from 'react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { useSecureAuth } from '@/hooks/useSecureAuth';
import { entityApi, useSecureMode, secureClient } from '@/lib/secureClient';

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
    status?: string;
  }>;
}

/**
 * Hook para gerenciar projetos
 * Usa Entity API (keyless) ou supabase direto conforme configuração
 */
export function useProjects() {
  const [projects, setProjects] = useState<ProjectWithDetails[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const { user, isAuthenticated } = useSecureAuth();
  const secureMode = useSecureMode();

  /**
   * Processa dados brutos do projeto para calcular campos derivados
   */
  const processProjectData = useCallback((projectsData: any[]): ProjectWithDetails[] => {
    return (projectsData || []).map(project => {
      const stages = (project.project_stages || project.stages || []).sort((a: any, b: any) => a.ordem - b.ordem);
      const teamMembers = project.project_team_members || project.team_members || [];
      
      // Calcular progresso baseado no status 'completed' das stages
      let progress = 0;
      const now = new Date();
      
      if (stages.length > 0) {
        const completedStages = stages.filter((stage: any) => 
          stage.status === 'completed'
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
  }, []);

  /**
   * Busca projetos via Entity API (modo seguro)
   */
  const fetchProjectsSecure = useCallback(async () => {
    console.log('[useProjects] Fetching via Entity API (secure mode)');
    
    const response = await entityApi.projects.list({ limit: 100 });
    
    if (response.error) {
      console.error('[useProjects] Entity API error:', response.error);
      throw new Error(response.error.message || 'Erro ao carregar projetos');
    }
    
    // Handle nested data format from projects-api
    const rawData = response.data;
    const projectsArray = Array.isArray(rawData) 
      ? rawData 
      : (rawData?.data || rawData?.projects || rawData?.items || []);
    
    console.log('[useProjects] Raw data type:', typeof rawData, 'isArray:', Array.isArray(rawData), 'extracted:', projectsArray.length);
    
    return processProjectData(projectsArray);
  }, [processProjectData]);

  /**
   * Busca projetos via secureClient (modo legado - para realtime)
   * Usa o proxy para garantir que RLS funcione com tokens opacos
   */
  const fetchProjectsLegacy = useCallback(async () => {
    console.log('[useProjects] Fetching via secureClient (proxy mode)');
    
    const { data: projectsData, error: projectsError } = await secureClient
      .from('projects')
      .select(`
        *,
        project_team_members:project_team_members(*),
        project_stages:project_stages(*)
      `)
      .order('updated_at', { ascending: false })
      .execute();

    if (projectsError) {
      throw projectsError;
    }

    return processProjectData(projectsData || []);
  }, [processProjectData]);

  /**
   * Função principal de fetch
   */
  const fetchProjects = useCallback(async () => {
    if (!isAuthenticated) {
      console.log('[useProjects] Not authenticated');
      setProjects([]);
      setIsLoading(false);
      return;
    }

    console.log('[useProjects] User:', user?.id);

    try {
      setIsLoading(true);
      setError(null);

      // Usar Entity API no modo seguro, mas também buscar via Supabase para realtime
      let projectsWithDetails: ProjectWithDetails[];
      
      if (secureMode) {
        projectsWithDetails = await fetchProjectsSecure();
      } else {
        projectsWithDetails = await fetchProjectsLegacy();
      }

      console.log('[useProjects] Loaded:', projectsWithDetails.length, 'projects');
      setProjects(projectsWithDetails);
    } catch (err) {
      console.error('[useProjects] Error:', err);
      const msg = err instanceof Error ? err.message : 'Erro ao carregar projetos';
      setError(msg);
      toast.error('Failed to load projects', { description: msg });
    } finally {
      setIsLoading(false);
    }
  }, [isAuthenticated, user?.id, secureMode, fetchProjectsSecure, fetchProjectsLegacy]);

  useEffect(() => {
    fetchProjects();

    // Subscribe to real-time updates (funciona em ambos os modos)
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
          console.log('[useProjects] Realtime update received');
          fetchProjects();
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'project_stages'
        },
        () => {
          fetchProjects();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [fetchProjects]);

  return {
    projects,
    isLoading,
    error,
    refetch: fetchProjects
  };
}
