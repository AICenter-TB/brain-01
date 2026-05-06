import { useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';

export function useProjectActionsSync() {
  const [isSyncing, setIsSyncing] = useState(false);
  const { toast } = useToast();

  const syncActionsWithStages = async (projectId: string) => {
    try {
      setIsSyncing(true);

      // 1. Get ALL stages (global) that have agents assigned
      const { data: allStagesData, error: stagesError } = await supabase
        .from('stages')
        .select('id, name, agent_id')
        .not('agent_id', 'is', null)
        .eq('status', 'active');

      if (stagesError) throw stagesError;


      if (!allStagesData || allStagesData.length === 0) {
        return;
      }

      // 2. Get all agents from these stages
      const agentIds = allStagesData.map((stage: any) => stage.agent_id);
      const { data: agentsData, error: agentsError } = await supabase
        .from('agents')
        .select('id, name')
        .in('id', agentIds)
        .eq('status', 'available');

      if (agentsError) throw agentsError;


      // 3. For each agent, create or update project_action
      for (const agent of agentsData || []) {
        const stageInfo = allStagesData.find((s: any) => s.agent_id === agent.id);
        
        if (!stageInfo) continue;

        // Check if action already exists
        const { data: existingAction } = await supabase
          .from('project_actions')
          .select('id, stage_id')
          .eq('project_id', projectId)
          .eq('agent_id', agent.id)
          .maybeSingle();

        if (existingAction) {
          // Just log that action exists
        } else {
          // Create new action (without stage_id - will be added when executed)
          await supabase
            .from('project_actions')
            .insert({
              project_id: projectId,
              agent_id: agent.id,
              stage_id: null, // Will be set when agent is executed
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
