import { useState, useEffect, useMemo } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Play, Clock, ChevronsDownUp, ChevronsUpDown } from "lucide-react";
import { secureClient } from "@/lib/secureClient";
import { useToast } from "@/hooks/use-toast";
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

interface CategoryGroup {
  id: string;
  name: string;
  color: string;
  agents: Agent[];
}

interface ProjectActionsSidebarProps {
  projectId: string;
  onActionStart: () => void;
}

export function ProjectActionsSidebar({ projectId, onActionStart }: ProjectActionsSidebarProps) {
  const [categoryGroups, setCategoryGroups] = useState<CategoryGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [startingAgents, setStartingAgents] = useState<Set<string>>(new Set());
  const [chatOpen, setChatOpen] = useState(false);
  const [chatAgent, setChatAgent] = useState<Agent | null>(null);
  const [expandedCategories, setExpandedCategories] = useState<string[]>([]);
  const { toast } = useToast();

  useEffect(() => {
    fetchAgentsWithCategories();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId]);

  useEffect(() => {
    // keep all expanded by default (and when the list changes)
    setExpandedCategories(categoryGroups.map((g) => g.id));
  }, [categoryGroups]);

  const fetchAgentsWithCategories = async () => {
    try {
      setLoading(true);

      // Fetch stages with category and agent info via secureClient
      const { data: stagesData, error: stagesError } = await secureClient
        .from("stages")
        .select("id, name, estimated_duration, agent_id, category_id, status, order_index")
        .eq("status", "active")
        .order("order_index", { ascending: true })
        .execute();

      if (stagesError) throw stagesError;

      // Filter stages that have agents assigned
      const stagesWithAgents = (stagesData || []).filter((s: any) => s.agent_id);

      if (stagesWithAgents.length === 0) {
        setCategoryGroups([]);
        return;
      }

      // Get unique category and agent IDs
      const categoryIds = [...new Set(stagesWithAgents.map((s: any) => s.category_id).filter(Boolean))];
      const agentIds = [...new Set(stagesWithAgents.map((s: any) => s.agent_id).filter(Boolean))];

      // Fetch categories
      const { data: categoriesData } = categoryIds.length > 0 
        ? await secureClient.from("stage_categories").select("id, name, color").in("id", categoryIds).execute()
        : { data: [] };

      // Fetch agents
      const { data: agentsData } = agentIds.length > 0 
        ? await secureClient.from("agents").select("id, name, description, category, icon, color, icone_url").in("id", agentIds).execute()
        : { data: [] };

      const categoriesMap = new Map<string, { id: string; name: string; color: string }>(
        (categoriesData || []).map((c: { id: string; name: string; color: string }) => [c.id, c])
      );
      const agentsMap = new Map<string, Agent>(
        (agentsData || []).map((a: Agent) => [a.id, a])
      );

      // Group agents by stage category
      const categoryMap = new Map<string, CategoryGroup>();

      stagesWithAgents.forEach((stage: { id: string; name: string; estimated_duration: string; agent_id: string; category_id: string }) => {
        const agent = agentsMap.get(stage.agent_id);
        const category = categoriesMap.get(stage.category_id);
        
        if (agent && category) {
          const categoryKey = category.id;

          if (!categoryMap.has(categoryKey)) {
            categoryMap.set(categoryKey, {
              id: category.id,
              name: category.name,
              color: category.color || "#6366f1",
              agents: [],
            });
          }

          // Check if agent already exists in this category (avoid duplicates)
          const existingAgents = categoryMap.get(categoryKey)!.agents;
          const agentExists = existingAgents.some(a => a.id === agent.id);
          
          if (!agentExists) {
            existingAgents.push({
              ...agent,
              stage_id: stage.id,
              stage_name: stage.name,
              estimated_duration: stage.estimated_duration || "10 - 20 minutes",
            });
          }
        }
      });

      setCategoryGroups(Array.from(categoryMap.values()));
    } catch (error) {
      console.error("Error fetching agents:", error);
      toast({
        title: "Error",
        description: "Failed to load agents",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const handleStartAgentClick = (agent: Agent) => {
    setChatAgent(agent);
    setChatOpen(true);
  };

  const totalAgents = useMemo(
    () => categoryGroups.reduce((acc, group) => acc + group.agents.length, 0),
    [categoryGroups]
  );

  const allExpanded = expandedCategories.length > 0 && expandedCategories.length === categoryGroups.length;

  const toggleAllCategories = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    if (allExpanded) {
      setExpandedCategories([]);
    } else {
      setExpandedCategories(categoryGroups.map((g) => g.id));
    }
  };

  return (
    <div className="w-full lg:w-96 lg:min-w-[384px] xl:w-[420px]">
      <Card className="border border-border rounded-lg bg-card overflow-hidden">
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between gap-3">
            <CardTitle className="flex items-center gap-2 text-base lg:text-lg">
              <div className="w-6 h-6 bg-primary/10 rounded flex items-center justify-center">
                <Play className="h-3 w-3 text-primary" />
              </div>
              Available Agents
            </CardTitle>

            {totalAgents > 0 && (
              <Button
                variant="ghost"
                size="icon"
                onClick={toggleAllCategories}
                className="h-8 w-8 text-muted-foreground hover:text-foreground"
                aria-label={allExpanded ? "Collapse all categories" : "Expand all categories"}
              >
                {allExpanded ? <ChevronsDownUp className="h-4 w-4" /> : <ChevronsUpDown className="h-4 w-4" />}
              </Button>
            )}
          </div>
        </CardHeader>

        <CardContent className="pt-0">
          {loading ? (
            <div className="text-center py-8">
              <p className="text-sm text-muted-foreground">Loading agents...</p>
            </div>
          ) : totalAgents === 0 ? (
            <div className="text-center py-8">
              <p className="text-sm text-muted-foreground">No agents available yet.</p>
            </div>
          ) : (
            <Accordion
              type="multiple"
              value={expandedCategories}
              onValueChange={(v) => setExpandedCategories(v as string[])}
              className="space-y-3"
            >
              {categoryGroups.map((group) => (
                <AccordionItem key={group.id} value={group.id} className="border rounded-lg bg-background overflow-hidden">
                  <AccordionTrigger className="hover:no-underline px-4 py-3 hover:bg-muted/50">
                    <div className="flex items-center gap-3">
                      <div
                        className="w-8 h-8 rounded-lg flex items-center justify-center"
                        style={{ backgroundColor: `${group.color}20` }}
                      >
                        <div className="w-3 h-3 rounded-full" style={{ backgroundColor: group.color }} />
                      </div>
                      <div className="text-left">
                        <div className="font-medium text-sm">{group.name}</div>
                        <p className="text-xs text-muted-foreground font-normal">
                          {group.agents.length} agent{group.agents.length !== 1 ? "s" : ""}
                        </p>
                      </div>
                    </div>
                  </AccordionTrigger>
                  <AccordionContent className="px-4 pb-4">
                    <div className="space-y-3">
                      {group.agents.map((agent) => (
                        <Card key={agent.id} className="border border-border overflow-hidden">
                          <CardHeader className="pb-2 lg:pb-3">
                            <div className="flex items-start gap-3">
                              {agent.icone_url ? (
                                <img
                                  src={agent.icone_url}
                                  alt={agent.name}
                                  className="w-10 h-10 rounded-lg object-cover shrink-0"
                                  loading="lazy"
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
                              {startingAgents.has(agent.id) ? "Starting..." : "Start Agent"}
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
        </CardContent>
      </Card>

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
