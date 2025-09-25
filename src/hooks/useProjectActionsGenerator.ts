import { useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';

export function useProjectActionsGenerator() {
  const [isGenerating, setIsGenerating] = useState(false);
  const { user } = useAuth();

  const generateActionsForProject = async (projectId: string) => {
    if (!user || !projectId) return;

    try {
      setIsGenerating(true);

      // First, get all available agents
      const { data: agents, error: agentsError } = await supabase
        .from('agents')
        .select('id, name, category')
        .eq('status', 'available');

      if (agentsError) throw agentsError;

      // Check if actions already exist for this project
      const { data: existingActions } = await supabase
        .from('project_actions')
        .select('id')
        .eq('project_id', projectId)
        .limit(1);

      // If actions already exist, don't generate new ones
      if (existingActions && existingActions.length > 0) {
        console.log('Actions already exist for project:', projectId);
        return;
      }

      console.log('Generating actions for project:', projectId, 'with agents:', agents);

      // Generate actions for each agent
      const actionsToInsert = agents?.map(agent => ({
        project_id: projectId,
        agent_id: agent.id,
        title: `${agent.name} Analysis`,
        description: `Perform ${agent.name} analysis for the project`,
        priority: 'medium',
        status: 'pending',
        required_info: ['Project scope', 'Objectives'],
        estimated_duration: '25-40 min',
        external_research_type: 'External Research'
      })) || [];

      if (actionsToInsert.length > 0) {
        const { error: insertError } = await supabase
          .from('project_actions')
          .insert(actionsToInsert);

        if (insertError) throw insertError;
      }
    } catch (error) {
      console.error('Error generating project actions:', error);
    } finally {
      setIsGenerating(false);
    }
  };

  return {
    generateActionsForProject,
    isGenerating
  };
}