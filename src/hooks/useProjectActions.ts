import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';

export interface ProjectAction {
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
}

export function useProjectActions(projectId: string) {
  const [actions, setActions] = useState<ProjectAction[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const { user } = useAuth();

  const fetchProjectActions = async () => {
    if (!user || !projectId) return;

    try {
      setIsLoading(true);
      setError(null);

      const { data: actionsData, error: actionsError } = await supabase
        .from('project_actions')
        .select(`
          *,
          agents(*)
        `)
        .eq('project_id', projectId);

      if (actionsError) throw actionsError;

      setActions((actionsData || []).map(action => ({
        ...action,
        agents: action.agents || { id: '', name: '', category: '' }
      })));
    } catch (err) {
      console.error('Error fetching project actions:', err);
      setError(err instanceof Error ? err.message : 'Error loading project actions');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchProjectActions();
  }, [user, projectId]);

  return {
    actions,
    isLoading,
    error,
    refetch: fetchProjectActions
  };
}