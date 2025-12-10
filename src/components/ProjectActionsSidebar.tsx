import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Play, Clock } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { AgentDocumentSelector } from "./AgentDocumentSelector";
import { AgentProjectChat } from "./AgentProjectChat";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";

interface Agent {
  id: string;
  name: string;
  description: string;
  category: string;
  icon: string;
  color: string;
  icone_url?: string;
  stage_id?: string;
  stage_name?: string;
  estimated_duration?: string;
}

interface StageGroup {
  id: string;
  name: string;
  color: string;
  agents: Agent[];
}

interface ProjectActionsSidebarProps {
  projectId: string;
  onActionStart: () => void;
}

export function ProjectActionsSidebar({
  projectId,
  onActionStart
}: ProjectActionsSidebarProps) {
  const [stageGroups, setStageGroups] = useState<StageGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [startingAgents, setStartingAgents] = useState<Set<string>>(new Set());
  const [selectorOpen, setSelectorOpen] = useState(false);
  const [selectedAgent, setSelectedAgent] = useState<Agent | null>(null);
  const [chatOpen, setChatOpen] = useState(false);
  const [chatAgent, setChatAgent] = useState<Agent | null>(null);
  const { toast } = useToast();

  useEffect(() => {
    fetchAgentsWithStages();
  }, [projectId]);

  const fetchAgentsWithStages = async () => {
    try {
      setLoading(true);

      // Get all stages that have agents assigned, including category info
      const { data: stagesData, error: stagesError } = await supabase
        .from('stages')
        .select(`
          id,
          name,
          estimated_duration,
          agent_id,
          category_id,
          stage_categories (
            id,
            name,
            color
          ),
          agents (
            id,
            name,
            description,
            category,
            icon,
            color,
            icone_url
          )
        `)
        .eq('status', 'active')
        .not('agent_id', 'is', null)
        .order('order_index', { ascending: true });

      if (stagesError) throw stagesError;

      // Group agents by stage
      const stageMap = new Map<string, StageGroup>();
      
      stagesData?.forEach((stage: any) => {
        if (stage.agents) {
          const agent = stage.agents;
          const stageKey = stage.id;
          
          if (!stageMap.has(stageKey)) {
            stageMap.set(stageKey, {
              id: stage.id,
              name: stage.name,
              color: stage.stage_categories?.color || '#6366f1',
              agents: []
            });
          }
          
          stageMap.get(stageKey)!.agents.push({
            ...agent,
            stage_id: stage.id,
            stage_name: stage.name,
            estimated_duration: stage.estimated_duration || '10 - 20 minutes'
          });
        }
      });

      setStageGroups(Array.from(stageMap.values()));
    } catch (error) {
      console.error('Error fetching agents:', error);
      toast({
        title: "Error",
        description: "Failed to load agents",
        variant: "destructive"
      });
    } finally {
      setLoading(false);
    }
  };

  const handleStartAgentClick = (agent: Agent) => {
    setChatAgent(agent);
    setChatOpen(true);
  };

  const handleDocumentsSelected = async (selectedDocuments: any[]) => {
    if (!selectedAgent) return;
    
    setSelectorOpen(false);
    setStartingAgents(prev => new Set(prev).add(selectedAgent.id));

    try {
      console.log('Starting agent:', selectedAgent.name);
      console.log('With selected documents:', selectedDocuments);

      const { data: actionData, error: actionError } = await supabase
        .from('project_actions')
        .insert({
          project_id: projectId,
          agent_id: selectedAgent.id,
          stage_id: null,
          title: `${selectedAgent.name} Analysis`,
          description: `Perform ${selectedAgent.name} analysis for the project`,
          priority: 'medium',
          status: 'running',
          required_info: ['Project scope', 'Objectives'],
          estimated_duration: selectedAgent.estimated_duration || '25-40 min',
          external_research_type: 'External Research'
        })
        .select()
        .single();

      if (actionError) throw actionError;

      const { data, error } = await supabase.functions.invoke('generate-agent-response', {
        body: {
          project_action_id: actionData.id,
          additional_documents: selectedDocuments.map(doc => ({
            title: doc.title,
            content: doc.content,
            agent_name: doc.agents?.name
          }))
        }
      });

      if (error) {
        console.error('Edge function error:', error);
        await supabase
          .from('project_actions')
          .update({ status: 'pending' })
          .eq('id', actionData.id);
        throw error;
      }

      console.log('Agent response generated:', data);

      toast({
        title: "Agent Completed",
        description: "The agent has completed the analysis and generated a response."
      });
      
      onActionStart();
    } catch (error) {
      console.error('Error starting agent:', error);
      toast({
        title: "Error",
        description: "Failed to start the agent. Please try again.",
        variant: "destructive"
      });
    } finally {
      setStartingAgents(prev => {
        const newSet = new Set(prev);
        newSet.delete(selectedAgent.id);
        return newSet;
      });
      setSelectedAgent(null);
    }
  };

  const totalAgents = stageGroups.reduce((acc, group) => acc + group.agents.length, 0);

  return (
    <div className="w-full lg:w-96 lg:min-w-[384px] xl:w-[420px] bg-background border-l border-border h-full overflow-y-auto">
      <div className="p-4 lg:p-6">
        <div className="flex items-center gap-2 mb-4 lg:mb-6">
          <div className="w-6 h-6 bg-primary/10 rounded flex items-center justify-center">
            <Play className="h-3 w-3 text-primary" />
          </div>
          <h2 className="text-base lg:text-lg font-semibold">Available Agents</h2>
        </div>

        {loading ? (
          <div className="text-center py-8">
            <p className="text-sm text-muted-foreground">Loading agents...</p>
          </div>
        ) : totalAgents === 0 ? (
          <div className="text-center py-8">
            <p className="text-sm text-muted-foreground">
              No agents available yet.
            </p>
          </div>
        ) : (
          <Accordion type="multiple" defaultValue={stageGroups.map(g => g.id)} className="space-y-3">
            {stageGroups.map(group => (
              <AccordionItem 
                key={group.id} 
                value={group.id}
                className="border rounded-lg bg-card overflow-hidden"
              >
                <AccordionTrigger className="hover:no-underline px-4 py-3 hover:bg-muted/50">
                  <div className="flex items-center gap-3">
                    <div 
                      className="w-8 h-8 rounded-lg flex items-center justify-center"
                      style={{ backgroundColor: `${group.color}20` }}
                    >
                      <div 
                        className="w-3 h-3 rounded-full"
                        style={{ backgroundColor: group.color }}
                      />
                    </div>
                    <div className="text-left">
                      <div className="font-medium text-sm">{group.name}</div>
                      <p className="text-xs text-muted-foreground font-normal">
                        {group.agents.length} agent{group.agents.length !== 1 ? 's' : ''}
                      </p>
                    </div>
                  </div>
                </AccordionTrigger>
                <AccordionContent className="px-4 pb-4">
                  <div className="space-y-3">
                    {group.agents.map(agent => (
                      <Card key={agent.id} className="border border-border">
                        <CardHeader className="pb-2 lg:pb-3">
                          <div className="flex items-start gap-3">
                            {agent.icone_url ? (
                              <img 
                                src={agent.icone_url} 
                                alt={agent.name}
                                className="w-10 h-10 rounded-lg object-cover shrink-0"
                              />
                            ) : (
                              <div 
                                className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0"
                                style={{ backgroundColor: `${agent.color}20` }}
                              >
                                <span className="text-xl" style={{ color: agent.color }}>
                                  {agent.icon}
                                </span>
                              </div>
                            )}
                            <div className="flex-1 min-w-0">
                              <CardTitle className="text-sm lg:text-base font-medium leading-tight">
                                {agent.name}
                              </CardTitle>
                              <p className="text-xs text-muted-foreground leading-relaxed mt-1 line-clamp-2">
                                {agent.description}
                              </p>
                            </div>
                          </div>
                        </CardHeader>

                        <CardContent className="pt-0 space-y-3">
                          <div className="flex items-center gap-2">
                            <Badge variant="outline" className="text-xs">
                              {agent.category}
                            </Badge>
                            <div className="flex items-center gap-1 text-xs text-muted-foreground">
                              <Clock className="h-3 w-3" />
                              {agent.estimated_duration}
                            </div>
                          </div>

                          <Button 
                            size="sm" 
                            onClick={() => handleStartAgentClick(agent)} 
                            disabled={startingAgents.has(agent.id)} 
                            className="w-full text-xs h-8"
                          >
                            <Play className="h-3 w-3 mr-1" />
                            {startingAgents.has(agent.id) ? 'Starting...' : 'Start Agent'}
                          </Button>
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        )}
      </div>

      {chatAgent && (
        <AgentProjectChat 
          agent={chatAgent}
          projectId={projectId}
          isOpen={chatOpen}
          onClose={() => {
            setChatOpen(false);
            setChatAgent(null);
          }}
          onNewResult={onActionStart}
        />
      )}
    </div>
  );
}
