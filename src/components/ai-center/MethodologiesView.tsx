import { useState, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Plus,
  Search,
  Pencil,
  Trash2,
  ChevronUp,
  ChevronDown,
  Bot,
  Zap,
  GripVertical,
  Layers,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { StageCategoryFormDialog } from "./StageCategoryFormDialog";
import { StageFormDialog } from "./StageFormDialog";
import { AgentFormDialog } from "./AgentFormDialog";

// ============= TYPES =============

interface StageAgent {
  id: string;
  stage_id: string;
  agent_id: string;
  order_index: number;
  agent: {
    id: string;
    name: string;
    icon: string | null;
    color: string | null;
    icone_url: string | null;
    is_plus: boolean;
    plus_dependencies: string[];
    status: string;
    category: string;
  };
}

interface Stage {
  id: string;
  name: string;
  description: string | null;
  category_id: string | null;
  order_index: number;
  estimated_duration: string | null;
  agent_id: string | null;
  required_agents: string[];
  deliverables: string[] | null;
  status: string;
  stage_agents: StageAgent[];
}

interface Methodology {
  id: string;
  name: string;
  description: string | null;
  color: string | null;
  icon: string | null;
  order_index: number;
  stages: Stage[];
}

// ============= COMPONENT =============

export function MethodologiesView() {
  const [searchTerm, setSearchTerm] = useState("");
  const [isMethodologyDialogOpen, setIsMethodologyDialogOpen] = useState(false);
  const [editingMethodology, setEditingMethodology] = useState<any>(null);
  const [isStageDialogOpen, setIsStageDialogOpen] = useState(false);
  const [editingStage, setEditingStage] = useState<any>(null);
  const [stageMethodologyId, setStageMethodologyId] = useState<string | null>(null);
  const [isAgentDialogOpen, setIsAgentDialogOpen] = useState(false);
  const [editingAgent, setEditingAgent] = useState<any>(null);
  const [deleteTarget, setDeleteTarget] = useState<{ type: string; id: string; name: string } | null>(null);

  const { toast } = useToast();
  const queryClient = useQueryClient();

  // ============= DATA FETCHING =============

  const { data: methodologies, isLoading } = useQuery({
    queryKey: ["methodologies-hierarchy"],
    queryFn: async () => {
      // 1. Fetch methodologies (stage_categories)
      const { data: categories, error: catError } = await supabase
        .from("stage_categories")
        .select("id, name, description, color, icon, order_index")
        .order("order_index", { ascending: true });

      if (catError) throw catError;

      // 2. Fetch stages with their agents through pivot
      const { data: stages, error: stagesError } = await supabase
        .from("stages")
        .select(`
          id, name, description, category_id, order_index,
          estimated_duration, agent_id, required_agents,
          deliverables, status
        `)
        .order("order_index", { ascending: true });

      if (stagesError) throw stagesError;

      // 3. Fetch stage_agents with agent details
      const { data: stageAgents, error: saError } = await supabase
        .from("stage_agents")
        .select(`
          id, stage_id, agent_id, order_index,
          agent:agents(id, name, icon, color, icone_url, is_plus, plus_dependencies, status, category)
        `)
        .order("order_index", { ascending: true });

      if (saError) throw saError;

      // 4. Build hierarchy
      const stageAgentsMap = new Map<string, StageAgent[]>();
      (stageAgents || []).forEach((sa: any) => {
        if (!sa.agent) return;
        const list = stageAgentsMap.get(sa.stage_id) || [];
        list.push(sa);
        stageAgentsMap.set(sa.stage_id, list);
      });

      const methodologiesResult: Methodology[] = (categories || []).map((cat: any) => ({
        ...cat,
        stages: (stages || [])
          .filter((s: any) => s.category_id === cat.id)
          .map((s: any) => ({
            ...s,
            stage_agents: stageAgentsMap.get(s.id) || [],
          }))
          .sort((a: Stage, b: Stage) => a.order_index - b.order_index),
      }));

      return methodologiesResult;
    },
  });

  // ============= MUTATIONS =============

  const deleteMethodologyMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("stage_categories").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["methodologies-hierarchy"] });
      toast({ title: "Methodology deleted" });
    },
  });

  const deleteStageMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("stages").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["methodologies-hierarchy"] });
      toast({ title: "Stage deleted" });
    },
  });

  const removeStageAgentMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("stage_agents").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["methodologies-hierarchy"] });
      toast({ title: "Agent removed from stage" });
    },
  });

  const reorderStageAgentMutation = useMutation({
    mutationFn: async ({ id, newIndex }: { id: string; newIndex: number }) => {
      const { error } = await supabase
        .from("stage_agents")
        .update({ order_index: newIndex })
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["methodologies-hierarchy"] });
    },
  });

  // ============= FILTER =============

  const filtered = useMemo(() => {
    if (!methodologies) return [];
    const q = searchTerm.trim().toLowerCase();
    if (!q) return methodologies;

    return methodologies
      .map((m) => ({
        ...m,
        stages: m.stages.filter(
          (s) =>
            s.name.toLowerCase().includes(q) ||
            s.stage_agents.some((sa) => sa.agent.name.toLowerCase().includes(q))
        ),
      }))
      .filter(
        (m) =>
          m.name.toLowerCase().includes(q) ||
          m.stages.length > 0
      );
  }, [methodologies, searchTerm]);

  // ============= HANDLERS =============

  const handleMoveAgent = (stageAgents: StageAgent[], index: number, direction: "up" | "down") => {
    const targetIndex = direction === "up" ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= stageAgents.length) return;

    const current = stageAgents[index];
    const target = stageAgents[targetIndex];

    // Swap order_index values
    reorderStageAgentMutation.mutate({ id: current.id, newIndex: target.order_index });
    reorderStageAgentMutation.mutate({ id: target.id, newIndex: current.order_index });
  };

  const handleDeleteConfirm = () => {
    if (!deleteTarget) return;
    if (deleteTarget.type === "methodology") deleteMethodologyMutation.mutate(deleteTarget.id);
    if (deleteTarget.type === "stage") deleteStageMutation.mutate(deleteTarget.id);
    if (deleteTarget.type === "stage_agent") removeStageAgentMutation.mutate(deleteTarget.id);
    setDeleteTarget(null);
  };

  const handleCreateStage = (methodologyId: string) => {
    setStageMethodologyId(methodologyId);
    setEditingStage(null);
    setIsStageDialogOpen(true);
  };

  const handleEditStage = (stage: Stage) => {
    setStageMethodologyId(stage.category_id);
    setEditingStage(stage);
    setIsStageDialogOpen(true);
  };

  // ============= RENDER =============

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="animate-pulse text-muted-foreground">Loading methodologies...</div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div className="relative max-w-sm w-full">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground w-4 h-4" />
          <Input
            placeholder="Search methodologies, stages or agents..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-10"
          />
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            onClick={() => {
              setEditingAgent(null);
              setIsAgentDialogOpen(true);
            }}
          >
            <Bot className="w-4 h-4 mr-2" />
            New Agent
          </Button>
          <Button
            onClick={() => {
              setEditingMethodology(null);
              setIsMethodologyDialogOpen(true);
            }}
          >
            <Plus className="w-4 h-4 mr-2" />
            New Methodology
          </Button>
        </div>
      </div>

      {/* Empty State */}
      {filtered.length === 0 && (
        <div className="text-center py-12 border rounded-lg bg-muted/30">
          <Layers className="w-12 h-12 mx-auto mb-4 text-muted-foreground" />
          <h3 className="text-lg font-semibold mb-2">No methodologies yet</h3>
          <p className="text-muted-foreground mb-4">
            Create your first methodology to organize stages and agents.
          </p>
          <Button
            onClick={() => {
              setEditingMethodology(null);
              setIsMethodologyDialogOpen(true);
            }}
          >
            <Plus className="w-4 h-4 mr-2" />
            Create Methodology
          </Button>
        </div>
      )}

      {/* Accordion Hierarchy */}
      <Accordion type="multiple" className="space-y-3">
        {filtered.map((methodology) => (
          <AccordionItem
            key={methodology.id}
            value={methodology.id}
            className="border rounded-xl overflow-hidden bg-card shadow-sm"
          >
            {/* === LEVEL 1: Methodology === */}
            <AccordionTrigger className="px-5 py-4 hover:no-underline hover:bg-muted/50">
              <div className="flex items-center gap-3 flex-1 mr-4">
                <div
                  className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0"
                  style={{ backgroundColor: methodology.color || "hsl(var(--primary))" }}
                >
                  <span className="text-white font-bold text-sm">
                    {methodology.name.charAt(0).toUpperCase()}
                  </span>
                </div>
                <div className="text-left flex-1">
                  <div className="flex items-center gap-2">
                    <h3 className="font-semibold text-base">{methodology.name}</h3>
                    <Badge variant="secondary" className="text-xs">
                      {methodology.stages.length} stage{methodology.stages.length !== 1 ? "s" : ""}
                    </Badge>
                  </div>
                  {methodology.description && (
                    <p className="text-sm text-muted-foreground line-clamp-1">
                      {methodology.description}
                    </p>
                  )}
                </div>
                <div className="flex gap-1" onClick={(e) => e.stopPropagation()}>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8"
                    onClick={() => {
                      setEditingMethodology(methodology);
                      setIsMethodologyDialogOpen(true);
                    }}
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 text-destructive hover:text-destructive"
                    onClick={() =>
                      setDeleteTarget({
                        type: "methodology",
                        id: methodology.id,
                        name: methodology.name,
                      })
                    }
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </div>
            </AccordionTrigger>

            <AccordionContent className="px-5 pb-5 pt-0">
              <div className="space-y-3 mt-2">
                {/* Stages list */}
                {methodology.stages.length === 0 && (
                  <div className="text-sm text-muted-foreground text-center py-6 border border-dashed rounded-lg">
                    No stages yet. Add a stage to this methodology.
                  </div>
                )}

                {methodology.stages.map((stage, stageIndex) => (
                  <div
                    key={stage.id}
                    className="border rounded-lg bg-background overflow-hidden"
                  >
                    {/* === LEVEL 2: Stage === */}
                    <div className="flex items-center justify-between p-4">
                      <div className="flex items-center gap-3 flex-1">
                        <div className="w-8 h-8 rounded-full bg-muted flex items-center justify-center shrink-0 font-semibold text-sm text-muted-foreground">
                          {stageIndex + 1}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <h4 className="font-medium">{stage.name}</h4>
                            <Badge
                              variant={stage.status === "active" ? "default" : "secondary"}
                              className="text-xs"
                            >
                              {stage.status === "active" ? "Active" : "Inactive"}
                            </Badge>
                            {stage.estimated_duration && (
                              <Badge variant="outline" className="text-xs">
                                ⏱ {stage.estimated_duration}
                              </Badge>
                            )}
                          </div>
                          {stage.description && (
                            <p className="text-xs text-muted-foreground mt-0.5 line-clamp-1">
                              {stage.description}
                            </p>
                          )}
                        </div>
                      </div>
                      <div className="flex gap-1 ml-2">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7"
                          onClick={() => handleEditStage(stage)}
                        >
                          <Pencil className="w-3 h-3" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 text-destructive hover:text-destructive"
                          onClick={() =>
                            setDeleteTarget({
                              type: "stage",
                              id: stage.id,
                              name: stage.name,
                            })
                          }
                        >
                          <Trash2 className="w-3 h-3" />
                        </Button>
                      </div>
                    </div>

                    {/* === LEVEL 3: Agents within stage === */}
                    {stage.stage_agents.length > 0 && (
                      <div className="border-t bg-muted/20 px-4 py-3">
                        <p className="text-xs font-medium text-muted-foreground mb-2 flex items-center gap-1">
                          <Bot className="w-3 h-3" />
                          Agents ({stage.stage_agents.length})
                        </p>
                        <div className="space-y-1.5">
                          {stage.stage_agents
                            .sort((a, b) => a.order_index - b.order_index)
                            .map((sa, agentIndex) => (
                              <div
                                key={sa.id}
                                className="flex items-center justify-between bg-background rounded-md px-3 py-2 border"
                              >
                                <div className="flex items-center gap-2.5">
                                  <GripVertical className="w-3.5 h-3.5 text-muted-foreground/50" />
                                  <span className="text-xs font-mono text-muted-foreground w-5">
                                    {agentIndex + 1}.
                                  </span>
                                  <div
                                    className="w-6 h-6 rounded-full flex items-center justify-center overflow-hidden shrink-0"
                                    style={{
                                      backgroundColor: sa.agent.color || "hsl(var(--primary))",
                                    }}
                                  >
                                    {sa.agent.icone_url ? (
                                      <img
                                        src={sa.agent.icone_url}
                                        alt={sa.agent.name}
                                        className="w-full h-full object-cover"
                                      />
                                    ) : (
                                      <span className="text-white text-xs font-medium">
                                        {sa.agent.name.charAt(0)}
                                      </span>
                                    )}
                                  </div>
                                  <span className="text-sm font-medium">{sa.agent.name}</span>
                                  {sa.agent.is_plus && (
                                    <Badge className="text-[10px] px-1.5 py-0 bg-amber-500/10 text-amber-600 border-amber-500/30 dark:bg-amber-500/20 dark:text-amber-400">
                                      <Zap className="w-2.5 h-2.5 mr-0.5" />
                                      Plus
                                    </Badge>
                                  )}
                                  <Badge variant="outline" className="text-[10px]">
                                    {sa.agent.category}
                                  </Badge>
                                </div>
                                <div className="flex items-center gap-0.5">
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    className="h-6 w-6"
                                    disabled={agentIndex === 0}
                                    onClick={() =>
                                      handleMoveAgent(stage.stage_agents, agentIndex, "up")
                                    }
                                  >
                                    <ChevronUp className="w-3 h-3" />
                                  </Button>
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    className="h-6 w-6"
                                    disabled={agentIndex === stage.stage_agents.length - 1}
                                    onClick={() =>
                                      handleMoveAgent(stage.stage_agents, agentIndex, "down")
                                    }
                                  >
                                    <ChevronDown className="w-3 h-3" />
                                  </Button>
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    className="h-6 w-6 text-destructive hover:text-destructive"
                                    onClick={() =>
                                      setDeleteTarget({
                                        type: "stage_agent",
                                        id: sa.id,
                                        name: `${sa.agent.name} from ${stage.name}`,
                                      })
                                    }
                                  >
                                    <Trash2 className="w-2.5 h-2.5" />
                                  </Button>
                                </div>
                              </div>
                            ))}
                        </div>
                      </div>
                    )}

                    {/* Deliverables */}
                    {stage.deliverables && stage.deliverables.length > 0 && (
                      <div className="border-t px-4 py-2">
                        <div className="flex flex-wrap gap-1">
                          {stage.deliverables.map((d, i) => (
                            <Badge key={i} variant="outline" className="text-[10px]">
                              {d}
                            </Badge>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                ))}

                {/* Add Stage Button */}
                <Button
                  variant="outline"
                  size="sm"
                  className="w-full border-dashed"
                  onClick={() => handleCreateStage(methodology.id)}
                >
                  <Plus className="w-3.5 h-3.5 mr-2" />
                  Add Stage to {methodology.name}
                </Button>
              </div>
            </AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>

      {/* ============= DIALOGS ============= */}

      {/* Methodology Form (reuses StageCategoryFormDialog) */}
      <StageCategoryFormDialog
        isOpen={isMethodologyDialogOpen}
        onClose={() => {
          setIsMethodologyDialogOpen(false);
          setEditingMethodology(null);
          queryClient.invalidateQueries({ queryKey: ["methodologies-hierarchy"] });
        }}
        category={editingMethodology}
      />

      {/* Stage Form */}
      <StageFormDialog
        isOpen={isStageDialogOpen}
        onClose={() => {
          setIsStageDialogOpen(false);
          setEditingStage(null);
          setStageMethodologyId(null);
          queryClient.invalidateQueries({ queryKey: ["methodologies-hierarchy"] });
        }}
        stage={editingStage}
        defaultCategoryId={stageMethodologyId}
      />

      {/* Agent Form */}
      <AgentFormDialog
        isOpen={isAgentDialogOpen}
        onClose={() => {
          setIsAgentDialogOpen(false);
          setEditingAgent(null);
          queryClient.invalidateQueries({ queryKey: ["methodologies-hierarchy"] });
        }}
        agent={editingAgent}
      />

      {/* Delete Confirmation */}
      <AlertDialog open={!!deleteTarget} onOpenChange={() => setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirm deletion</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete "{deleteTarget?.name}"? This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteConfirm}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
