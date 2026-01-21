import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useSecureAuth } from '@/hooks/useSecureAuth';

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
  const { userId } = useSecureAuth();

  const updateActionStatus = async (actionId: string, status: string) => {
    try {
      const { error } = await supabase
        .from('project_actions')
        .update({ status })
        .eq('id', actionId);

      if (error) throw error;
      
      // Update local state
      setActions(prev => 
        prev.map(action => 
          action.id === actionId ? { ...action, status } : action
        )
      );
    } catch (err) {
      console.error('Error updating action status:', err);
    }
  };

  const fetchProjectActions = async () => {
    if (!userId || !projectId) return;

    try {
      setIsLoading(true);
      setError(null);

      console.log('Fetching project actions for project:', projectId);

      const { data: actionsData, error: actionsError } = await supabase
        .from('project_actions')
        .select(`
          id,
          title,
          description,
          priority,
          status,
          required_info,
          estimated_duration,
          external_research_type,
          agent_id
        `)
        .eq('project_id', projectId)
        .order('created_at', { ascending: true });

      if (actionsError) {
        console.error('Error fetching project actions:', actionsError);
        throw actionsError;
      }

      console.log('Fetched actions data:', actionsData);

      // Transform actions to include agent data
      const actionsWithAgents = await Promise.all(
        (actionsData || []).map(async (action) => {
          const { data: agentData } = await supabase
            .from('agents')
            .select('id, name, description, category, prompt')
            .eq('id', action.agent_id)
            .single();

          return {
            ...action,
            agents: agentData || { 
              id: action.agent_id, 
              name: 'Unknown Agent', 
              category: 'general' 
            }
          };
        })
      );

      console.log('Actions with agents:', actionsWithAgents);
      setActions(actionsWithAgents);
    } catch (err) {
      console.error('Error fetching project actions:', err);
      setError(err instanceof Error ? err.message : 'Error loading project actions');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchProjectActions();
  }, [userId, projectId]);

  return {
    actions,
    isLoading,
    error,
    refetch: fetchProjectActions,
    updateActionStatus
  };
}
