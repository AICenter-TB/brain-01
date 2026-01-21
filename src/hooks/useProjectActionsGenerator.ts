import { useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useSecureAuth } from '@/hooks/useSecureAuth';

export function useProjectActionsGenerator() {
  const [isGenerating, setIsGenerating] = useState(false);
  const { userId } = useSecureAuth();

  const generateActionsForProject = async (projectId: string) => {
    if (!userId || !projectId) return;

    try {
      setIsGenerating(true);

      // Get project stages with their associated master stages
      const { data: projectStages, error: stagesError } = await supabase
        .from('project_stages')
        .select('id, nome, agentes_ia')
        .eq('project_id', projectId)
        .order('ordem');

      if (stagesError) {
        console.error('Error fetching project stages:', stagesError);
      }

      // Get master stages to find agent associations
      const { data: masterStages, error: masterStagesError } = await supabase
        .from('stages')
        .select('id, name, agent_id');

      if (masterStagesError) {
        console.error('Error fetching master stages:', masterStagesError);
      }

      // Create a map of stage name to project stage id and agent_id
      const stageMap = new Map();
      if (projectStages && masterStages) {
        projectStages.forEach(ps => {
          const masterStage = masterStages.find(ms => ms.name === ps.nome);
          if (masterStage && masterStage.agent_id) {
            stageMap.set(masterStage.agent_id, ps.id);
          }
        });
      }

      console.log('Stage to agent mapping:', Object.fromEntries(stageMap));

      // Get all available agents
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

      // Generate actions for each agent, linking to stage if exists
      const actionsToInsert = agents?.map(agent => ({
        project_id: projectId,
        agent_id: agent.id,
        stage_id: stageMap.get(agent.id) || null,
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
