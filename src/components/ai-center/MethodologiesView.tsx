import { useState, useMemo, useCallback } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { restrictToVerticalAxis } from "@dnd-kit/modifiers";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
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
  ChevronRight,
  Bot,
  Zap,
  Layers,
  LayoutGrid,
  List,
  Eye,
  EyeOff,
  UserPlus,
  Check,
} from "lucide-react";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useToast } from "@/hooks/use-toast";
import { StageCategoryFormDialog } from "./StageCategoryFormDialog";
import { StageFormDialog } from "./StageFormDialog";
import { AgentFormDialog } from "./AgentFormDialog";
import { SortableStageItem } from "./SortableStageItem";
import { SortableAgentItem } from "./SortableAgentItem";
import { cn } from "@/lib/utils";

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

// Color palette for methodologies
const METHODOLOGY_COLORS = [
  { bg: "from-indigo-500/15 to-indigo-600/5", border: "border-indigo-500/30", text: "text-indigo-600 dark:text-indigo-400", dot: "bg-indigo-500", line: "border-indigo-300 dark:border-indigo-700" },
  { bg: "from-violet-500/15 to-violet-600/5", border: "border-violet-500/30", text: "text-violet-600 dark:text-violet-400", dot: "bg-violet-500", line: "border-violet-300 dark:border-violet-700" },
  { bg: "from-cyan-500/15 to-cyan-600/5", border: "border-cyan-500/30", text: "text-cyan-600 dark:text-cyan-400", dot: "bg-cyan-500", line: "border-cyan-300 dark:border-cyan-700" },
  { bg: "from-emerald-500/15 to-emerald-600/5", border: "border-emerald-500/30", text: "text-emerald-600 dark:text-emerald-400", dot: "bg-emerald-500", line: "border-emerald-300 dark:border-emerald-700" },
  { bg: "from-amber-500/15 to-amber-600/5", border: "border-amber-500/30", text: "text-amber-600 dark:text-amber-400", dot: "bg-amber-500", line: "border-amber-300 dark:border-amber-700" },
  { bg: "from-rose-500/15 to-rose-600/5", border: "border-rose-500/30", text: "text-rose-600 dark:text-rose-400", dot: "bg-rose-500", line: "border-rose-300 dark:border-rose-700" },
  { bg: "from-pink-500/15 to-pink-600/5", border: "border-pink-500/30", text: "text-pink-600 dark:text-pink-400", dot: "bg-pink-500", line: "border-pink-300 dark:border-pink-700" },
  { bg: "from-lime-500/15 to-lime-600/5", border: "border-lime-500/30", text: "text-lime-600 dark:text-lime-400", dot: "bg-lime-500", line: "border-lime-300 dark:border-lime-700" },
];

type ViewMode = "tree" | "workflow";

// ============= COMPONENT =============

export function MethodologiesView() {
  const [searchTerm, setSearchTerm] = useState("");
  const [viewMode, setViewMode] = useState<ViewMode>("tree");
  const [expandedMethodologies, setExpandedMethodologies] = useState<Set<string>>(new Set());
  const [expandedStages, setExpandedStages] = useState<Set<string>>(new Set());
  const [isMethodologyDialogOpen, setIsMethodologyDialogOpen] = useState(false);
  const [editingMethodology, setEditingMethodology] = useState<any>(null);
  const [isStageDialogOpen, setIsStageDialogOpen] = useState(false);
  const [editingStage, setEditingStage] = useState<any>(null);
  const [stageMethodologyId, setStageMethodologyId] = useState<string | null>(null);
  const [isAgentDialogOpen, setIsAgentDialogOpen] = useState(false);
  const [editingAgent, setEditingAgent] = useState<any>(null);
  const [deleteTarget, setDeleteTarget] = useState<{ type: string; id: string; name: string } | null>(null);
  const [addAgentStageId, setAddAgentStageId] = useState<string | null>(null);
  const [agentSearchTerm, setAgentSearchTerm] = useState("");

  const { toast } = useToast();
  const queryClient = useQueryClient();

  // ============= DATA FETCHING =============

  const { data: methodologies, isLoading } = useQuery({
    queryKey: ["methodologies-hierarchy"],
    queryFn: async () => {
      const { data: categories, error: catError } = await supabase
        .from("stage_categories")
        .select("id, name, description, color, icon, order_index")
        .order("order_index", { ascending: true });

      if (catError) throw catError;

      const { data: stages, error: stagesError } = await supabase
        .from("stages")
        .select(`
          id, name, description, category_id, order_index,
          estimated_duration, agent_id, required_agents,
          deliverables, status
        `)
        .order("order_index", { ascending: true });

      if (stagesError) throw stagesError;

      const { data: stageAgents, error: saError } = await supabase
        .from("stage_agents")
        .select(`
          id, stage_id, agent_id, order_index,
          agent:agents(id, name, icon, color, icone_url, is_plus, plus_dependencies, status, category)
        `)
        .order("order_index", { ascending: true });

      if (saError) throw saError;

      const stageAgentsMap = new Map<string, StageAgent[]>();
      (stageAgents || []).forEach((sa: any) => {
        if (!sa.agent) return;
        const list = stageAgentsMap.get(sa.stage_id) || [];
        list.push(sa);
        stageAgentsMap.set(sa.stage_id, list);
      });

      const result: Methodology[] = (categories || []).map((cat: any) => ({
        ...cat,
        stages: (stages || [])
          .filter((s: any) => s.category_id === cat.id)
          .map((s: any) => ({
            ...s,
            stage_agents: stageAgentsMap.get(s.id) || [],
          }))
          .sort((a: Stage, b: Stage) => a.order_index - b.order_index),
      }));

      return result;
    },
  });

  // ============= ALL AGENTS MAP (for dependency tooltips) =============
  const allAgentsMap = useMemo(() => {
    const map = new Map<string, string>();
    methodologies?.forEach(m => {
      m.stages.forEach(s => {
        s.stage_agents.forEach(sa => {
          map.set(sa.agent.id, sa.agent.name);
        });
      });
    });
    return map;
  }, [methodologies]);

  // ============= ALL AGENTS QUERY (for add-to-stage popover) =============
  const { data: allAgentsList } = useQuery({
    queryKey: ["all-agents-list"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("agents")
        .select("id, name, icon, color, icone_url, is_plus, category, status")
        .eq("status", "active")
        .order("name");
      if (error) throw error;
      return data || [];
    },
  });

  // ============= MUTATIONS =============

  const addAgentToStageMutation = useMutation({
    mutationFn: async ({ stageId, agentId, orderIndex }: { stageId: string; agentId: string; orderIndex: number }) => {
      const { error } = await supabase.from("stage_agents").insert({
        stage_id: stageId,
        agent_id: agentId,
        order_index: orderIndex,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["methodologies-hierarchy"] });
      toast({ title: "Agent added to stage" });
      setAddAgentStageId(null);
      setAgentSearchTerm("");
    },
    onError: (error: any) => {
      toast({ title: "Error adding agent", description: error.message, variant: "destructive" });
    },
  });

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

  const reorderStageMutation = useMutation({
    mutationFn: async ({ id, newIndex }: { id: string; newIndex: number }) => {
      const { error } = await supabase
        .from("stages")
        .update({ order_index: newIndex })
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["methodologies-hierarchy"] });
    },
  });

  // ============= DND SENSORS =============

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const handleStageDragEnd = useCallback((event: DragEndEvent, methodology: Methodology) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const stages = [...methodology.stages].sort((a, b) => a.order_index - b.order_index);
    const oldIndex = stages.findIndex(s => s.id === active.id);
    const newIndex = stages.findIndex(s => s.id === over.id);
    if (oldIndex === -1 || newIndex === -1) return;

    // Swap order_index values for all affected stages
    const reordered = [...stages];
    const [moved] = reordered.splice(oldIndex, 1);
    reordered.splice(newIndex, 0, moved);

    reordered.forEach((stage, idx) => {
      if (stage.order_index !== idx) {
        reorderStageMutation.mutate({ id: stage.id, newIndex: idx });
      }
    });
  }, [reorderStageMutation]);

  const handleAgentDragEnd = useCallback((event: DragEndEvent, stageAgents: StageAgent[]) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const sorted = [...stageAgents].sort((a, b) => a.order_index - b.order_index);
    const oldIndex = sorted.findIndex(sa => sa.id === active.id);
    const newIndex = sorted.findIndex(sa => sa.id === over.id);
    if (oldIndex === -1 || newIndex === -1) return;

    const reordered = [...sorted];
    const [moved] = reordered.splice(oldIndex, 1);
    reordered.splice(newIndex, 0, moved);

    reordered.forEach((sa, idx) => {
      if (sa.order_index !== idx) {
        reorderStageAgentMutation.mutate({ id: sa.id, newIndex: idx });
      }
    });
  }, [reorderStageAgentMutation]);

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

  const toggleMethodology = (id: string) => {
    setExpandedMethodologies(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleStage = (id: string) => {
    setExpandedStages(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const expandAll = () => {
    const mIds = new Set(filtered.map(m => m.id));
    const sIds = new Set(filtered.flatMap(m => m.stages.map(s => s.id)));
    setExpandedMethodologies(mIds);
    setExpandedStages(sIds);
  };

  const collapseAll = () => {
    setExpandedMethodologies(new Set());
    setExpandedStages(new Set());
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

  const handleEditAgent = async (agentId: string) => {
    const { data, error } = await supabase
      .from("agents")
      .select("*")
      .eq("id", agentId)
      .single();
    if (error || !data) {
      toast({ title: "Error loading agent", variant: "destructive" });
      return;
    }
    setEditingAgent(data);
    setIsAgentDialogOpen(true);
  };

  const getColorScheme = (index: number) => METHODOLOGY_COLORS[index % METHODOLOGY_COLORS.length];

  // Helper: get agents not already in a stage
  const getAvailableAgentsForStage = (stage: Stage) => {
    const existingIds = new Set(stage.stage_agents.map(sa => sa.agent_id));
    return (allAgentsList || []).filter(a => !existingIds.has(a.id));
  };

  // Render the Add Agent popover button
  const renderAddAgentButton = (stage: Stage, size: "sm" | "xs" = "sm") => {
    const isOpen = addAgentStageId === stage.id;
    const availableAgents = getAvailableAgentsForStage(stage);
    const filteredAgents = agentSearchTerm.trim()
      ? availableAgents.filter(a => a.name.toLowerCase().includes(agentSearchTerm.trim().toLowerCase()))
      : availableAgents;

    return (
      <Popover
        open={isOpen}
        onOpenChange={(open) => {
          setAddAgentStageId(open ? stage.id : null);
          if (!open) setAgentSearchTerm("");
        }}
      >
        <PopoverTrigger asChild>
          <Button
            variant="ghost"
            size={size === "xs" ? "sm" : "sm"}
            className={cn(
              "border border-dashed rounded-lg text-muted-foreground hover:text-foreground hover:border-primary/40 transition-colors",
              size === "xs" ? "h-7 text-[10px] px-2 gap-1" : "h-8 text-xs px-3 gap-1.5"
            )}
          >
            <UserPlus className={size === "xs" ? "w-3 h-3" : "w-3.5 h-3.5"} />
            Add Agent
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-72 p-0" align="start">
          <div className="p-3 border-b">
            <div className="flex items-center gap-2">
              <Search className="w-4 h-4 text-muted-foreground shrink-0" />
              <Input
                placeholder="Search agents..."
                value={agentSearchTerm}
                onChange={(e) => setAgentSearchTerm(e.target.value)}
                className="h-8 text-sm border-0 shadow-none focus-visible:ring-0 p-0"
              />
            </div>
          </div>
          <ScrollArea className="max-h-56">
            {filteredAgents.length === 0 ? (
              <div className="text-center py-6 text-sm text-muted-foreground">
                {availableAgents.length === 0 ? "All agents already added" : "No agents found"}
              </div>
            ) : (
              <div className="p-1.5 space-y-0.5">
                {filteredAgents.map((agent) => (
                  <button
                    key={agent.id}
                    className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-md hover:bg-muted/60 transition-colors text-left"
                    onClick={() => {
                      addAgentToStageMutation.mutate({
                        stageId: stage.id,
                        agentId: agent.id,
                        orderIndex: stage.stage_agents.length,
                      });
                    }}
                  >
                    <div
                      className="w-6 h-6 rounded-md flex items-center justify-center overflow-hidden shrink-0 shadow-sm"
                      style={{ backgroundColor: agent.color || "#6366f1" }}
                    >
                      {agent.icone_url ? (
                        <img src={agent.icone_url} alt="" className="w-full h-full object-cover" />
                      ) : (
                        <span className="text-white text-[10px] font-bold">{agent.name.charAt(0)}</span>
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate">{agent.name}</p>
                      <p className="text-[10px] text-muted-foreground">{agent.category}</p>
                    </div>
                    {agent.is_plus && (
                      <Badge className="text-[8px] px-1 py-0 bg-amber-500/15 text-amber-600 border-amber-500/30 dark:text-amber-400 shrink-0">
                        <Zap className="w-2 h-2" />
                      </Badge>
                    )}
                  </button>
                ))}
              </div>
            )}
          </ScrollArea>
        </PopoverContent>
      </Popover>
    );
  };

  // ============= RENDER =============

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-16">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 border-2 border-primary border-t-transparent rounded-full animate-spin" />
          <span className="text-sm text-muted-foreground">Loading methodologies...</span>
        </div>
      </div>
    );
  }

  return (
    <TooltipProvider>
      <div className="space-y-6">
        {/* ============= HEADER ============= */}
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
          <div className="flex items-center gap-2">
            {/* View mode toggle */}
            <div className="flex items-center border rounded-lg overflow-hidden">
              <Button
                variant={viewMode === "tree" ? "default" : "ghost"}
                size="sm"
                className="rounded-none h-8 px-3"
                onClick={() => setViewMode("tree")}
              >
                <List className="w-3.5 h-3.5 mr-1.5" />
                Tree
              </Button>
              <Button
                variant={viewMode === "workflow" ? "default" : "ghost"}
                size="sm"
                className="rounded-none h-8 px-3"
                onClick={() => setViewMode("workflow")}
              >
                <LayoutGrid className="w-3.5 h-3.5 mr-1.5" />
                Workflow
              </Button>
            </div>

            {/* Expand/Collapse */}
            <Button variant="outline" size="sm" className="h-8" onClick={expandAll}>
              <Eye className="w-3.5 h-3.5 mr-1.5" />
              Expand
            </Button>
            <Button variant="outline" size="sm" className="h-8" onClick={collapseAll}>
              <EyeOff className="w-3.5 h-3.5 mr-1.5" />
              Collapse
            </Button>

            {/* Actions */}
            <Button
              variant="outline"
              size="sm"
              className="h-8"
              onClick={() => {
                setEditingAgent(null);
                setIsAgentDialogOpen(true);
              }}
            >
              <Bot className="w-3.5 h-3.5 mr-1.5" />
              New Agent
            </Button>
            <Button
              size="sm"
              className="h-8"
              onClick={() => {
                setEditingMethodology(null);
                setIsMethodologyDialogOpen(true);
              }}
            >
              <Plus className="w-3.5 h-3.5 mr-1.5" />
              New Methodology
            </Button>
          </div>
        </div>

        {/* ============= STATS BAR ============= */}
        {filtered.length > 0 && (
          <div className="flex items-center gap-6 text-sm text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <Layers className="w-4 h-4" />
              <strong className="text-foreground">{filtered.length}</strong> methodologies
            </span>
            <span className="flex items-center gap-1.5">
              <ChevronRight className="w-4 h-4" />
              <strong className="text-foreground">{filtered.reduce((sum, m) => sum + m.stages.length, 0)}</strong> stages
            </span>
            <span className="flex items-center gap-1.5">
              <Bot className="w-4 h-4" />
              <strong className="text-foreground">{filtered.reduce((sum, m) => sum + m.stages.reduce((s2, st) => s2 + st.stage_agents.length, 0), 0)}</strong> agents
            </span>
          </div>
        )}

        {/* ============= EMPTY STATE ============= */}
        {filtered.length === 0 && (
          <div className="text-center py-16 border-2 border-dashed rounded-xl bg-muted/20">
            <Layers className="w-14 h-14 mx-auto mb-4 text-muted-foreground/50" />
            <h3 className="text-lg font-semibold mb-2">No methodologies yet</h3>
            <p className="text-muted-foreground mb-6 max-w-md mx-auto">
              Create your first methodology to organize stages and agents into a powerful execution framework.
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

        {/* ============= TREE VIEW ============= */}
        {viewMode === "tree" && (
          <div className="space-y-4">
            {filtered.map((methodology, mIndex) => {
              const colors = getColorScheme(mIndex);
              const isExpanded = expandedMethodologies.has(methodology.id);
              const totalAgents = methodology.stages.reduce((sum, s) => sum + s.stage_agents.length, 0);

              return (
                <div key={methodology.id} className={cn("rounded-xl border overflow-hidden transition-all duration-200", colors.border)}>
                  {/* === LEVEL 1: Methodology Header === */}
                  <div
                    className={cn(
                      "bg-gradient-to-r px-5 py-4 cursor-pointer select-none transition-colors",
                      colors.bg,
                      "hover:opacity-90"
                    )}
                    onClick={() => toggleMethodology(methodology.id)}
                  >
                    <div className="flex items-center gap-4">
                      <ChevronRight
                        className={cn(
                          "w-5 h-5 transition-transform duration-200 shrink-0",
                          colors.text,
                          isExpanded && "rotate-90"
                        )}
                      />
                      <div
                        className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0 shadow-sm"
                        style={{ backgroundColor: methodology.color || "#6366f1" }}
                      >
                        <span className="text-white font-bold text-base">
                          {methodology.name.charAt(0).toUpperCase()}
                        </span>
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2.5 flex-wrap">
                          <h3 className={cn("font-bold text-lg", colors.text)}>
                            {methodology.name}
                          </h3>
                          <Badge variant="secondary" className="text-xs font-normal">
                            {methodology.stages.length} stage{methodology.stages.length !== 1 ? "s" : ""}
                          </Badge>
                          {totalAgents > 0 && (
                            <Badge variant="outline" className="text-xs font-normal">
                              {totalAgents} agent{totalAgents !== 1 ? "s" : ""}
                            </Badge>
                          )}
                        </div>
                        {methodology.description && (
                          <p className="text-sm text-muted-foreground mt-0.5 line-clamp-1">
                            {methodology.description}
                          </p>
                        )}
                      </div>
                      <div className="flex gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                        <Tooltip>
                          <TooltipTrigger asChild>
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
                          </TooltipTrigger>
                          <TooltipContent>Edit Methodology</TooltipContent>
                        </Tooltip>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 text-destructive hover:text-destructive"
                              onClick={() =>
                                setDeleteTarget({ type: "methodology", id: methodology.id, name: methodology.name })
                              }
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent>Delete Methodology</TooltipContent>
                        </Tooltip>
                      </div>
                    </div>
                  </div>

                   {/* === Expanded Content === */}
                  {isExpanded && (
                    <div className="px-6 py-5 bg-card/50">
                      <div className="relative ml-4">
                        {/* Vertical connecting line */}
                        {methodology.stages.length > 0 && (
                          <div
                            className={cn(
                              "absolute left-[18px] top-4 bottom-12 border-l-2 border-dashed opacity-60",
                              colors.line
                            )}
                          />
                        )}

                        <DndContext
                          sensors={sensors}
                          collisionDetection={closestCenter}
                          modifiers={[restrictToVerticalAxis]}
                          onDragEnd={(event) => handleStageDragEnd(event, methodology)}
                        >
                          <SortableContext
                            items={methodology.stages.map(s => s.id)}
                            strategy={verticalListSortingStrategy}
                          >
                            <div className="space-y-2.5">
                              {methodology.stages.length === 0 && (
                                <div className="text-sm text-muted-foreground text-center py-10 border-2 border-dashed rounded-xl bg-muted/10">
                                  No stages yet. Add a stage to start building this methodology.
                                </div>
                              )}

                              {methodology.stages.map((stage, stageIndex) => {
                                const isStageExpanded = expandedStages.has(stage.id);
                                const sortedAgents = [...stage.stage_agents].sort((a, b) => a.order_index - b.order_index);

                                return (
                                  <SortableStageItem key={stage.id} id={stage.id}>
                                    {/* Horizontal connector dot */}
                                    <div className="absolute left-[13px] top-[22px] z-[2]">
                                      <div
                                        className="w-3 h-3 rounded-full border-2 border-card"
                                        style={{ backgroundColor: methodology.color || "#6366f1" }}
                                      />
                                    </div>

                                    <div className="ml-10">
                                      {/* === LEVEL 2: Stage Card === */}
                                      <div className="border rounded-xl bg-background overflow-hidden shadow-card hover:shadow-card-hover transition-all duration-200 group">
                                        <div
                                          className="flex items-center justify-between px-4 py-3.5 cursor-pointer select-none hover:bg-muted/20 transition-colors"
                                          onClick={() => toggleStage(stage.id)}
                                        >
                                          <div className="flex items-center gap-3.5 flex-1 min-w-0">
                                            <ChevronRight
                                              className={cn(
                                                "w-4 h-4 transition-transform duration-200 shrink-0 text-muted-foreground",
                                                isStageExpanded && "rotate-90"
                                              )}
                                            />
                                            <div
                                              className="w-10 h-10 rounded-full flex items-center justify-center shrink-0 text-white font-bold text-base shadow-md ring-2 ring-background"
                                              style={{ backgroundColor: methodology.color || "#6366f1" }}
                                            >
                                              {stageIndex + 1}
                                            </div>
                                            <div className="flex-1 min-w-0">
                                              <div className="flex items-center gap-2.5 flex-wrap">
                                                <h4 className="font-semibold text-[15px] text-foreground">{stage.name}</h4>
                                                <Badge
                                                  variant={stage.status === "active" ? "default" : "secondary"}
                                                  className="text-[10px] px-2 py-0.5 font-medium"
                                                >
                                                  {stage.status === "active" ? "Active" : "Inactive"}
                                                </Badge>
                                                {stage.estimated_duration && (
                                                  <span className="text-xs text-muted-foreground">
                                                    {stage.estimated_duration}
                                                  </span>
                                                )}
                                                {sortedAgents.length > 0 && (
                                                  <span className="text-xs text-muted-foreground flex items-center gap-1">
                                                    <Bot className="w-3.5 h-3.5" />
                                                    {sortedAgents.length}
                                                  </span>
                                                )}
                                              </div>
                                              {stage.description && (
                                                <p className="text-xs text-muted-foreground mt-1 line-clamp-1">
                                                  {stage.description}
                                                </p>
                                              )}
                                            </div>
                                          </div>
                                          <div className="flex gap-1 ml-3 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity" onClick={(e) => e.stopPropagation()}>
                                            <Tooltip>
                                              <TooltipTrigger asChild>
                                                <Button
                                                  variant="ghost"
                                                  size="icon"
                                                  className="h-8 w-8"
                                                  onClick={() => handleEditStage(stage)}
                                                >
                                                  <Pencil className="w-3.5 h-3.5" />
                                                </Button>
                                              </TooltipTrigger>
                                              <TooltipContent>Edit Stage</TooltipContent>
                                            </Tooltip>
                                            <Tooltip>
                                              <TooltipTrigger asChild>
                                                <Button
                                                  variant="ghost"
                                                  size="icon"
                                                  className="h-8 w-8 text-destructive hover:text-destructive"
                                                  onClick={() =>
                                                    setDeleteTarget({ type: "stage", id: stage.id, name: stage.name })
                                                  }
                                                >
                                                  <Trash2 className="w-3.5 h-3.5" />
                                                </Button>
                                              </TooltipTrigger>
                                              <TooltipContent>Delete Stage</TooltipContent>
                                            </Tooltip>
                                          </div>
                                        </div>

                                        {/* === LEVEL 3: Agents (expanded) with DnD === */}
                                        {isStageExpanded && (
                                          <div className="border-t bg-muted/5 px-4 py-3.5">
                                            <p className="text-[11px] font-semibold text-muted-foreground mb-2.5 uppercase tracking-wider flex items-center gap-1.5">
                                              <Bot className="w-3.5 h-3.5" />
                                              Agents{sortedAgents.length > 0 ? " — Drag to reorder" : ""}
                                            </p>
                                            {sortedAgents.length > 0 && (
                                            <DndContext
                                              sensors={sensors}
                                              collisionDetection={closestCenter}
                                              modifiers={[restrictToVerticalAxis]}
                                              onDragEnd={(event) => handleAgentDragEnd(event, stage.stage_agents)}
                                            >
                                              <SortableContext
                                                items={sortedAgents.map(sa => sa.id)}
                                                strategy={verticalListSortingStrategy}
                                              >
                                                <div className="space-y-2">
                                                  {sortedAgents.map((sa, agentIndex) => (
                                                    <SortableAgentItem key={sa.id} id={sa.id} isPlus={sa.agent.is_plus}>
                                                      <span className="text-xs font-mono text-muted-foreground w-8 shrink-0">
                                                        {stageIndex + 1}.{agentIndex + 1}
                                                      </span>
                                                      <div
                                                        className="w-7 h-7 rounded-lg flex items-center justify-center overflow-hidden shrink-0 shadow-sm"
                                                        style={{ backgroundColor: sa.agent.color || methodology.color || "#6366f1" }}
                                                      >
                                                        {sa.agent.icone_url ? (
                                                          <img
                                                            src={sa.agent.icone_url}
                                                            alt={sa.agent.name}
                                                            className="w-full h-full object-cover"
                                                          />
                                                        ) : (
                                                          <span className="text-white text-xs font-bold">
                                                            {sa.agent.name.charAt(0)}
                                                          </span>
                                                        )}
                                                      </div>
                                                      <span className="text-sm font-medium truncate">{sa.agent.name}</span>
                                                      {sa.agent.is_plus && (
                                                        <Tooltip>
                                                          <TooltipTrigger asChild>
                                                            <Badge className="text-[10px] px-1.5 py-0 bg-amber-500/15 text-amber-600 border-amber-500/30 dark:text-amber-400 cursor-help shrink-0">
                                                              <Zap className="w-2.5 h-2.5 mr-0.5" />
                                                              Plus
                                                            </Badge>
                                                          </TooltipTrigger>
                                                          <TooltipContent side="top" className="max-w-xs">
                                                            <p className="font-semibold mb-1">Agent Plus — Dependencies</p>
                                                            {sa.agent.plus_dependencies && sa.agent.plus_dependencies.length > 0 ? (
                                                              <ul className="text-xs space-y-0.5">
                                                                {sa.agent.plus_dependencies.map(depId => (
                                                                  <li key={depId} className="flex items-center gap-1">
                                                                    <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" />
                                                                    {allAgentsMap.get(depId) || depId}
                                                                  </li>
                                                                ))}
                                                              </ul>
                                                            ) : (
                                                              <p className="text-xs text-muted-foreground">No dependencies configured</p>
                                                            )}
                                                          </TooltipContent>
                                                        </Tooltip>
                                                      )}
                                                      <Badge variant="outline" className="text-[10px] shrink-0">
                                                        {sa.agent.category}
                                                      </Badge>
                                                      <div className="flex gap-0.5 ml-auto shrink-0 opacity-0 group-hover:opacity-100 transition-opacity">
                                                        <Tooltip>
                                                          <TooltipTrigger asChild>
                                                            <Button
                                                              variant="ghost"
                                                              size="icon"
                                                              className="h-6 w-6"
                                                              onClick={() => handleEditAgent(sa.agent.id)}
                                                            >
                                                              <Pencil className="w-2.5 h-2.5" />
                                                            </Button>
                                                          </TooltipTrigger>
                                                          <TooltipContent>Edit Agent</TooltipContent>
                                                        </Tooltip>
                                                        <Tooltip>
                                                          <TooltipTrigger asChild>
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
                                                          </TooltipTrigger>
                                                          <TooltipContent>Remove Agent</TooltipContent>
                                                        </Tooltip>
                                                      </div>
                                                    </SortableAgentItem>
                                                  ))}
                                                </div>
                                              </SortableContext>
                                            </DndContext>
                                            )}
                                            <div className="mt-2.5">
                                              {renderAddAgentButton(stage, "sm")}
                                            </div>
                                          </div>
                                        )}

                                        {/* Deliverables */}
                                        {isStageExpanded && stage.deliverables && stage.deliverables.length > 0 && (
                                          <div className="border-t px-4 py-3 bg-muted/5">
                                            <p className="text-[10px] uppercase tracking-wider text-muted-foreground mb-1.5 font-semibold">Deliverables</p>
                                            <div className="flex flex-wrap gap-1.5">
                                              {stage.deliverables.map((d, i) => (
                                                <Badge key={i} variant="outline" className="text-[10px]">{d}</Badge>
                                              ))}
                                            </div>
                                          </div>
                                        )}
                                      </div>
                                    </div>
                                  </SortableStageItem>
                                );
                              })}
                            </div>
                          </SortableContext>
                        </DndContext>

                        {/* Add Stage Button */}
                        <div className="ml-10 mt-3">
                          <Button
                            variant="outline"
                            size="sm"
                            className="w-full border-dashed h-10 rounded-xl text-muted-foreground hover:text-foreground"
                            onClick={() => handleCreateStage(methodology.id)}
                          >
                            <Plus className="w-4 h-4 mr-2" />
                            Add Stage
                          </Button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* ============= WORKFLOW VIEW ============= */}
        {viewMode === "workflow" && (
          <div className="space-y-6">
            {filtered.map((methodology, mIndex) => {
              const colors = getColorScheme(mIndex);

              return (
                <div key={methodology.id} className={cn("rounded-xl border overflow-hidden", colors.border)}>
                  <div className={cn("bg-gradient-to-r px-5 py-3", colors.bg)}>
                    <div className="flex items-center gap-3">
                      <div
                        className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
                        style={{ backgroundColor: methodology.color || "#6366f1" }}
                      >
                        <span className="text-white font-bold text-sm">
                          {methodology.name.charAt(0).toUpperCase()}
                        </span>
                      </div>
                      <h3 className={cn("font-bold text-base", colors.text)}>{methodology.name}</h3>
                      {methodology.description && (
                        <span className="text-xs text-muted-foreground hidden sm:inline truncate max-w-xs">
                          {methodology.description}
                        </span>
                      )}
                      <div className="flex gap-1 ml-auto shrink-0" onClick={(e) => e.stopPropagation()}>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7"
                              onClick={() => handleCreateStage(methodology.id)}
                            >
                              <Plus className="w-3 h-3" />
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent>Add Stage</TooltipContent>
                        </Tooltip>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7"
                              onClick={() => {
                                setEditingMethodology(methodology);
                                setIsMethodologyDialogOpen(true);
                              }}
                            >
                              <Pencil className="w-3 h-3" />
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent>Edit Methodology</TooltipContent>
                        </Tooltip>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7 text-destructive hover:text-destructive"
                              onClick={() =>
                                setDeleteTarget({ type: "methodology", id: methodology.id, name: methodology.name })
                              }
                            >
                              <Trash2 className="w-3 h-3" />
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent>Delete Methodology</TooltipContent>
                        </Tooltip>
                      </div>
                    </div>
                  </div>

                  {/* Workflow columns with DnD */}
                  <div className="p-4 bg-card overflow-x-auto">
                    {methodology.stages.length === 0 ? (
                      <div className="text-sm text-muted-foreground text-center py-6 border-2 border-dashed rounded-lg bg-muted/10">
                        No stages yet.
                        <Button
                          variant="link"
                          size="sm"
                          className="ml-1"
                          onClick={() => handleCreateStage(methodology.id)}
                        >
                          Add one
                        </Button>
                      </div>
                    ) : (
                      <DndContext
                        sensors={sensors}
                        collisionDetection={closestCenter}
                        onDragEnd={(event) => handleStageDragEnd(event, methodology)}
                      >
                        <SortableContext
                          items={methodology.stages.map(s => s.id)}
                          strategy={verticalListSortingStrategy}
                        >
                          <div className="flex gap-3 min-w-max">
                            {methodology.stages.map((stage, stageIndex) => {
                              const sortedAgents = [...stage.stage_agents].sort((a, b) => a.order_index - b.order_index);

                              return (
                                <div key={stage.id} className="flex items-start gap-3">
                                  <SortableStageItem id={stage.id}>
                                    <div className="w-60 shrink-0 ml-6">
                                      <div className="rounded-xl border p-3 bg-background shadow-sm hover:shadow-md transition-shadow group">
                                        {/* Stage header */}
                                        <div className="flex items-center gap-2 mb-2.5">
                                          <div
                                            className="w-7 h-7 rounded-full flex items-center justify-center text-white text-xs font-bold shrink-0 shadow-sm"
                                            style={{ backgroundColor: methodology.color || "#6366f1" }}
                                          >
                                            {stageIndex + 1}
                                          </div>
                                          <h4 className="font-semibold text-sm truncate flex-1">{stage.name}</h4>
                                          <div className="flex gap-0.5 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity">
                                            <Tooltip>
                                              <TooltipTrigger asChild>
                                                <Button
                                                  variant="ghost"
                                                  size="icon"
                                                  className="h-6 w-6"
                                                  onClick={() => handleEditStage(stage)}
                                                >
                                                  <Pencil className="w-2.5 h-2.5" />
                                                </Button>
                                              </TooltipTrigger>
                                              <TooltipContent>Edit Stage</TooltipContent>
                                            </Tooltip>
                                            <Tooltip>
                                              <TooltipTrigger asChild>
                                                <Button
                                                  variant="ghost"
                                                  size="icon"
                                                  className="h-6 w-6 text-destructive hover:text-destructive"
                                                  onClick={() =>
                                                    setDeleteTarget({ type: "stage", id: stage.id, name: stage.name })
                                                  }
                                                >
                                                  <Trash2 className="w-2.5 h-2.5" />
                                                </Button>
                                              </TooltipTrigger>
                                              <TooltipContent>Delete Stage</TooltipContent>
                                            </Tooltip>
                                          </div>
                                        </div>

                                        {stage.description && (
                                          <p className="text-[10px] text-muted-foreground mb-2 line-clamp-2">{stage.description}</p>
                                        )}

                                        <div className="flex items-center gap-1.5 mb-2.5">
                                          <Badge
                                            variant={stage.status === "active" ? "default" : "secondary"}
                                            className="text-[9px] px-1.5 py-0"
                                          >
                                            {stage.status === "active" ? "Active" : "Inactive"}
                                          </Badge>
                                          {stage.estimated_duration && (
                                            <span className="text-[10px] text-muted-foreground">{stage.estimated_duration}</span>
                                          )}
                                        </div>

                                        {/* Agents list with DnD */}
                                        {sortedAgents.length > 0 ? (
                                          <DndContext
                                            sensors={sensors}
                                            collisionDetection={closestCenter}
                                            modifiers={[restrictToVerticalAxis]}
                                            onDragEnd={(event) => handleAgentDragEnd(event, stage.stage_agents)}
                                          >
                                            <SortableContext
                                              items={sortedAgents.map(sa => sa.id)}
                                              strategy={verticalListSortingStrategy}
                                            >
                                              <div className="space-y-1.5">
                                                {sortedAgents.map((sa) => (
                                                  <SortableAgentItem key={sa.id} id={sa.id} isPlus={sa.agent.is_plus}>
                                                    <div
                                                      className="w-5 h-5 rounded flex items-center justify-center overflow-hidden shrink-0"
                                                      style={{ backgroundColor: sa.agent.color || "#6366f1" }}
                                                    >
                                                      {sa.agent.icone_url ? (
                                                        <img src={sa.agent.icone_url} alt="" className="w-full h-full object-cover" />
                                                      ) : (
                                                        <span className="text-white text-[9px] font-bold">{sa.agent.name.charAt(0)}</span>
                                                      )}
                                                    </div>
                                                    <span className="text-xs truncate flex-1">{sa.agent.name}</span>
                                                    {sa.agent.is_plus && (
                                                      <Tooltip>
                                                        <TooltipTrigger asChild>
                                                          <Badge className="text-[8px] px-1 py-0 bg-amber-500/15 text-amber-600 border-amber-500/30 dark:text-amber-400 cursor-help shrink-0">
                                                            <Zap className="w-2 h-2" />
                                                          </Badge>
                                                        </TooltipTrigger>
                                                        <TooltipContent side="top" className="max-w-xs">
                                                          <p className="font-semibold mb-1">Plus Dependencies</p>
                                                          {sa.agent.plus_dependencies && sa.agent.plus_dependencies.length > 0 ? (
                                                            <ul className="text-xs space-y-0.5">
                                                              {sa.agent.plus_dependencies.map(depId => (
                                                                <li key={depId} className="flex items-center gap-1">
                                                                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" />
                                                                  {allAgentsMap.get(depId) || depId}
                                                                </li>
                                                              ))}
                                                            </ul>
                                                          ) : (
                                                            <p className="text-xs text-muted-foreground">No dependencies</p>
                                                          )}
                                                        </TooltipContent>
                                                      </Tooltip>
                                                    )}
                                                    <div className="flex gap-0.5 ml-auto shrink-0 opacity-0 group-hover:opacity-100 transition-opacity">
                                                      <Tooltip>
                                                        <TooltipTrigger asChild>
                                                          <Button
                                                            variant="ghost"
                                                            size="icon"
                                                            className="h-5 w-5"
                                                            onClick={() => handleEditAgent(sa.agent.id)}
                                                          >
                                                            <Pencil className="w-2 h-2" />
                                                          </Button>
                                                        </TooltipTrigger>
                                                        <TooltipContent>Edit Agent</TooltipContent>
                                                      </Tooltip>
                                                      <Tooltip>
                                                        <TooltipTrigger asChild>
                                                          <Button
                                                            variant="ghost"
                                                            size="icon"
                                                            className="h-5 w-5 text-destructive hover:text-destructive"
                                                            onClick={() =>
                                                              setDeleteTarget({
                                                                type: "stage_agent",
                                                                id: sa.id,
                                                                name: `${sa.agent.name} from ${stage.name}`,
                                                              })
                                                            }
                                                          >
                                                            <Trash2 className="w-2 h-2" />
                                                          </Button>
                                                        </TooltipTrigger>
                                                        <TooltipContent>Remove Agent</TooltipContent>
                                                      </Tooltip>
                                                    </div>
                                                  </SortableAgentItem>
                                                ))}
                                              </div>
                                            </SortableContext>
                                          </DndContext>
                                        ) : null}

                                        {/* Add Agent button */}
                                        <div className="mt-2">
                                          {renderAddAgentButton(stage, "xs")}
                                        </div>

                                        {/* Deliverables */}
                                        {stage.deliverables && stage.deliverables.length > 0 && (
                                          <div className="mt-2.5 pt-2 border-t">
                                            <p className="text-[9px] uppercase tracking-wider text-muted-foreground mb-1 font-semibold">Deliverables</p>
                                            <div className="flex flex-wrap gap-1">
                                              {stage.deliverables.map((d, i) => (
                                                <Badge key={i} variant="outline" className="text-[9px]">{d}</Badge>
                                              ))}
                                            </div>
                                          </div>
                                        )}
                                      </div>
                                    </div>
                                  </SortableStageItem>

                                  {/* Arrow between stages */}
                                  {stageIndex < methodology.stages.length - 1 && (
                                    <div className="flex items-center pt-8 shrink-0">
                                      <ChevronRight className={cn("w-5 h-5", colors.text)} />
                                    </div>
                                  )}
                                </div>
                              );
                            })}

                            {/* Add stage column */}
                            <div className="flex items-start pt-0 shrink-0">
                              <Button
                                variant="outline"
                                className="w-40 h-full min-h-[120px] border-dashed rounded-xl text-muted-foreground hover:text-foreground flex flex-col gap-2"
                                onClick={() => handleCreateStage(methodology.id)}
                              >
                                <Plus className="w-5 h-5" />
                                <span className="text-xs">Add Stage</span>
                              </Button>
                            </div>
                          </div>
                        </SortableContext>
                      </DndContext>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* ============= DIALOGS ============= */}

        <StageCategoryFormDialog
          isOpen={isMethodologyDialogOpen}
          onClose={() => {
            setIsMethodologyDialogOpen(false);
            setEditingMethodology(null);
            queryClient.invalidateQueries({ queryKey: ["methodologies-hierarchy"] });
          }}
          category={editingMethodology}
        />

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
    </TooltipProvider>
  );
}
