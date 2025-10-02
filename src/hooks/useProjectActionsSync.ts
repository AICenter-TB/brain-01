import { useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';

export function useProjectActionsSync() {
  const [isSyncing, setIsSyncing] = useState(false);
  const { toast } = useToast();

  const syncActionsWithStages = async (projectId: string) => {
    try {
      setIsSyncing(true);
      console.log('Syncing actions with stages for project:', projectId);

      // 1. Get all project stages with their agents
      const { data: stagesData, error: stagesError } = await supabase
        .from('project_stages')
        .select('id, nome, agentes_ia')
        .eq('project_id', projectId);

      if (stagesError) throw stagesError;

      console.log('Project stages:', stagesData);

      // 2. Build a map of agent names to stage IDs
      const agentToStageMap = new Map<string, string>();
      (stagesData || []).forEach((stage: any) => {
        (stage.agentes_ia || []).forEach((agentName: string) => {
          agentToStageMap.set(agentName, stage.id);
        });
      });

      console.log('Agent to stage map:', Object.fromEntries(agentToStageMap));

      // 3. Get all agents that match the names in stages
      if (agentToStageMap.size === 0) {
        console.log('No agents defined in stages');
        return;
      }

      const agentNames = Array.from(agentToStageMap.keys());
      const { data: agentsData, error: agentsError } = await supabase
        .from('agents')
        .select('id, name')
        .in('name', agentNames)
        .eq('status', 'available');

      if (agentsError) throw agentsError;

      console.log('Matching agents:', agentsData);

      // 4. For each agent, create or update project_action
      for (const agent of agentsData || []) {
        const stageId = agentToStageMap.get(agent.name);
        
        if (!stageId) continue;

        // Check if action already exists
        const { data: existingAction } = await supabase
          .from('project_actions')
          .select('id, stage_id')
          .eq('project_id', projectId)
          .eq('agent_id', agent.id)
          .maybeSingle();

        if (existingAction) {
          // Update stage_id if it's different
          if (existingAction.stage_id !== stageId) {
            console.log(`Updating action for agent ${agent.name} with stage_id ${stageId}`);
            await supabase
              .from('project_actions')
              .update({ stage_id: stageId })
              .eq('id', existingAction.id);
          }
        } else {
          // Create new action
          console.log(`Creating action for agent ${agent.name} with stage_id ${stageId}`);
          await supabase
            .from('project_actions')
            .insert({
              project_id: projectId,
              agent_id: agent.id,
              stage_id: stageId,
              title: `${agent.name} Analysis`,
              description: `Perform ${agent.name} analysis for the project`,
              priority: 'medium',
              status: 'pending',
              required_info: ['Project scope', 'Objectives'],
              estimated_duration: '25-40 min',
              external_research_type: 'External Research'
            });
        }
      }

      console.log('Actions synced successfully');
    } catch (error) {
      console.error('Error syncing actions with stages:', error);
      toast({
        title: "Error",
        description: "Failed to sync actions with stages",
        variant: "destructive"
      });
    } finally {
      setIsSyncing(false);
    }
  };

  return {
    syncActionsWithStages,
    isSyncing
  };
}
