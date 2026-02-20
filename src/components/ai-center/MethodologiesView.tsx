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
  ChevronDown,
  Bot,
  Zap,
  Layers,
  LayoutGrid,
  List,
  Eye,
  EyeOff,
  UserPlus,
  Package,
  FileBox,
  Unlink,
  ArrowRightLeft,
} from "lucide-react";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useToast } from "@/hooks/use-toast";
import { MethodologyFormDialog } from "./MethodologyFormDialog";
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

interface Task {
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

interface Deliverable {
  id: string;
  name: string;
  description: string | null;
  color: string | null;
  icon: string | null;
  order_index: number;
  methodology_id: string | null;
  tasks: Task[];
}

interface MethodologyData {
  id: string;
  name: string;
  description: string | null;
  color: string | null;
  icon: string | null;
  order_index: number;
  deliverables: Deliverable[];
}

// Color palette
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
  const [expandedDeliverables, setExpandedDeliverables] = useState<Set<string>>(new Set());
  const [expandedTasks, setExpandedTasks] = useState<Set<string>>(new Set());

  // Methodology dialog
  const [isMethodologyDialogOpen, setIsMethodologyDialogOpen] = useState(false);
  const [editingMethodology, setEditingMethodology] = useState<any>(null);

  // Deliverable dialog (stage_categories)
  const [isDeliverableDialogOpen, setIsDeliverableDialogOpen] = useState(false);
  const [editingDeliverable, setEditingDeliverable] = useState<any>(null);
  const [deliverableMethodologyId, setDeliverableMethodologyId] = useState<string | null>(null);

  // Task dialog (stages)
  const [isTaskDialogOpen, setIsTaskDialogOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<any>(null);
  const [taskDeliverableId, setTaskDeliverableId] = useState<string | null>(null);

  // Agent dialog
  const [isAgentDialogOpen, setIsAgentDialogOpen] = useState(false);
  const [editingAgent, setEditingAgent] = useState<any>(null);

  // Delete
  const [deleteTarget, setDeleteTarget] = useState<{ type: string; id: string; name: string } | null>(null);

  // Add agent popover
  const [addAgentTaskId, setAddAgentTaskId] = useState<string | null>(null);
  const [agentSearchTerm, setAgentSearchTerm] = useState("");

  const { toast } = useToast();
  const queryClient = useQueryClient();

  // ============= DATA FETCHING =============

  const { data: hierarchyData, isLoading } = useQuery({
    queryKey: ["methodologies-full-hierarchy"],
    queryFn: async () => {
      // Fetch all four levels in parallel
      const [methRes, catRes, stagesRes, saRes] = await Promise.all([
        supabase.from("methodologies").select("*").order("order_index"),
        supabase.from("stage_categories").select("*").order("order_index"),
        supabase.from("stages").select("id, name, description, category_id, order_index, estimated_duration, agent_id, required_agents, deliverables, status").order("order_index"),
        supabase.from("stage_agents").select("id, stage_id, agent_id, order_index, agent:agents(id, name, icon, color, icone_url, is_plus, plus_dependencies, status, category)").order("order_index"),
      ]);

      if (methRes.error) throw methRes.error;
      if (catRes.error) throw catRes.error;
      if (stagesRes.error) throw stagesRes.error;
      if (saRes.error) throw saRes.error;

      // Build stage_agents map
      const stageAgentsMap = new Map<string, StageAgent[]>();
      (saRes.data || []).forEach((sa: any) => {
        if (!sa.agent) return;
        const list = stageAgentsMap.get(sa.stage_id) || [];
        list.push(sa);
        stageAgentsMap.set(sa.stage_id, list);
      });

      // Build tasks from stages
      const allTasks: Task[] = (stagesRes.data || []).map((s: any) => ({
        ...s,
        stage_agents: stageAgentsMap.get(s.id) || [],
      }));

      // Build deliverables from stage_categories
      const allDeliverables: Deliverable[] = (catRes.data || []).map((cat: any) => ({
        ...cat,
        tasks: allTasks
          .filter(t => t.category_id === cat.id)
          .sort((a, b) => a.order_index - b.order_index),
      }));

      // Build methodologies
      const methodologies: MethodologyData[] = (methRes.data || []).map((m: any) => ({
        ...m,
        deliverables: allDeliverables
          .filter(d => d.methodology_id === m.id)
          .sort((a, b) => a.order_index - b.order_index),
      }));

      // Free tasks: tasks without a deliverable (category_id is null)
      const freeTasks = allTasks
        .filter(t => !t.category_id)
        .sort((a, b) => a.order_index - b.order_index);

      // Orphan deliverables: deliverables without a methodology
      const orphanDeliverables = allDeliverables
        .filter(d => !d.methodology_id)
        .sort((a, b) => a.order_index - b.order_index);

      return { methodologies, freeTasks, orphanDeliverables };
    },
  });

  const methodologies = hierarchyData?.methodologies || [];
  const freeTasks = hierarchyData?.freeTasks || [];
  const orphanDeliverables = hierarchyData?.orphanDeliverables || [];

  // ============= ALL AGENTS MAP =============
  const allAgentsMap = useMemo(() => {
    const map = new Map<string, string>();
    const processTask = (t: Task) => {
      t.stage_agents.forEach(sa => map.set(sa.agent.id, sa.agent.name));
    };
    methodologies.forEach(m => m.deliverables.forEach(d => d.tasks.forEach(processTask)));
    orphanDeliverables.forEach(d => d.tasks.forEach(processTask));
    freeTasks.forEach(processTask);
    return map;
  }, [methodologies, freeTasks, orphanDeliverables]);

  // ============= ALL AGENTS LIST =============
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

  const addAgentToTaskMutation = useMutation({
    mutationFn: async ({ stageId, agentId, orderIndex }: { stageId: string; agentId: string; orderIndex: number }) => {
      const { error } = await supabase.from("stage_agents").insert({
        stage_id: stageId, agent_id: agentId, order_index: orderIndex,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["methodologies-full-hierarchy"] });
      toast({ title: "Agent added to task" });
      setAddAgentTaskId(null);
      setAgentSearchTerm("");
    },
    onError: (error: any) => {
      toast({ title: "Error adding agent", description: error.message, variant: "destructive" });
    },
  });

  const deleteMethodologyMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("methodologies").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["methodologies-full-hierarchy"] });
      toast({ title: "Methodology deleted" });
    },
  });

  const deleteDeliverableMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("stage_categories").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["methodologies-full-hierarchy"] });
      toast({ title: "Deliverable deleted" });
    },
  });

  const deleteTaskMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("stages").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["methodologies-full-hierarchy"] });
      toast({ title: "Task deleted" });
    },
  });

  const removeStageAgentMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("stage_agents").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["methodologies-full-hierarchy"] });
      toast({ title: "Agent removed from task" });
    },
  });

  const reorderStageAgentMutation = useMutation({
    mutationFn: async ({ id, newIndex }: { id: string; newIndex: number }) => {
      const { error } = await supabase.from("stage_agents").update({ order_index: newIndex }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["methodologies-full-hierarchy"] });
    },
  });

  const moveDeliverableMutation = useMutation({
    mutationFn: async ({ deliverableId, methodologyId }: { deliverableId: string; methodologyId: string | null }) => {
      const { error } = await supabase.from("stage_categories").update({ methodology_id: methodologyId }).eq("id", deliverableId);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["methodologies-full-hierarchy"] });
      toast({ title: "Deliverable moved successfully" });
    },
    onError: (error: any) => {
      toast({ title: "Error moving deliverable", description: error.message, variant: "destructive" });
    },
  });

  const reorderTaskMutation = useMutation({
    mutationFn: async ({ id, newIndex }: { id: string; newIndex: number }) => {
      const { error } = await supabase.from("stages").update({ order_index: newIndex }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["methodologies-full-hierarchy"] });
    },
  });

  // ============= DND =============

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const handleTaskDragEnd = useCallback((event: DragEndEvent, tasks: Task[]) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const sorted = [...tasks].sort((a, b) => a.order_index - b.order_index);
    const oldIdx = sorted.findIndex(s => s.id === active.id);
    const newIdx = sorted.findIndex(s => s.id === over.id);
    if (oldIdx === -1 || newIdx === -1) return;
    const reordered = [...sorted];
    const [moved] = reordered.splice(oldIdx, 1);
    reordered.splice(newIdx, 0, moved);
    reordered.forEach((t, idx) => {
      if (t.order_index !== idx) reorderTaskMutation.mutate({ id: t.id, newIndex: idx });
    });
  }, [reorderTaskMutation]);

  const handleAgentDragEnd = useCallback((event: DragEndEvent, stageAgents: StageAgent[]) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const sorted = [...stageAgents].sort((a, b) => a.order_index - b.order_index);
    const oldIdx = sorted.findIndex(sa => sa.id === active.id);
    const newIdx = sorted.findIndex(sa => sa.id === over.id);
    if (oldIdx === -1 || newIdx === -1) return;
    const reordered = [...sorted];
    const [moved] = reordered.splice(oldIdx, 1);
    reordered.splice(newIdx, 0, moved);
    reordered.forEach((sa, idx) => {
      if (sa.order_index !== idx) reorderStageAgentMutation.mutate({ id: sa.id, newIndex: idx });
    });
  }, [reorderStageAgentMutation]);

  // ============= FILTER =============

  const filtered = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return { methodologies, freeTasks, orphanDeliverables };

    const filterTasks = (tasks: Task[]) =>
      tasks.filter(t =>
        t.name.toLowerCase().includes(q) ||
        t.stage_agents.some(sa => sa.agent.name.toLowerCase().includes(q))
      );

    const filterDeliverables = (deliverables: Deliverable[]) =>
      deliverables
        .map(d => ({ ...d, tasks: filterTasks(d.tasks) }))
        .filter(d => d.name.toLowerCase().includes(q) || d.tasks.length > 0);

    const filteredMethodologies = methodologies
      .map(m => ({ ...m, deliverables: filterDeliverables(m.deliverables) }))
      .filter(m => m.name.toLowerCase().includes(q) || m.deliverables.length > 0);

    return {
      methodologies: filteredMethodologies,
      freeTasks: filterTasks(freeTasks),
      orphanDeliverables: filterDeliverables(orphanDeliverables),
    };
  }, [methodologies, freeTasks, orphanDeliverables, searchTerm]);

  // ============= TOGGLE =============

  const toggleMethodology = (id: string) => {
    setExpandedMethodologies(prev => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  const toggleDeliverable = (id: string) => {
    setExpandedDeliverables(prev => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  const toggleTask = (id: string) => {
    setExpandedTasks(prev => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  const expandAll = () => {
    setExpandedMethodologies(new Set(filtered.methodologies.map(m => m.id)));
    const dIds = new Set([
      ...filtered.methodologies.flatMap(m => m.deliverables.map(d => d.id)),
      ...filtered.orphanDeliverables.map(d => d.id),
    ]);
    setExpandedDeliverables(dIds);
    const tIds = new Set([
      ...filtered.methodologies.flatMap(m => m.deliverables.flatMap(d => d.tasks.map(t => t.id))),
      ...filtered.orphanDeliverables.flatMap(d => d.tasks.map(t => t.id)),
      ...filtered.freeTasks.map(t => t.id),
    ]);
    setExpandedTasks(tIds);
  };

  const collapseAll = () => {
    setExpandedMethodologies(new Set());
    setExpandedDeliverables(new Set());
    setExpandedTasks(new Set());
  };

  // ============= HANDLERS =============

  const handleDeleteConfirm = () => {
    if (!deleteTarget) return;
    if (deleteTarget.type === "methodology") deleteMethodologyMutation.mutate(deleteTarget.id);
    if (deleteTarget.type === "deliverable") deleteDeliverableMutation.mutate(deleteTarget.id);
    if (deleteTarget.type === "task") deleteTaskMutation.mutate(deleteTarget.id);
    if (deleteTarget.type === "stage_agent") removeStageAgentMutation.mutate(deleteTarget.id);
    setDeleteTarget(null);
  };

  const handleCreateDeliverable = (methodologyId: string) => {
    setDeliverableMethodologyId(methodologyId);
    setEditingDeliverable(null);
    setIsDeliverableDialogOpen(true);
  };

  const handleEditDeliverable = (deliverable: Deliverable) => {
    setDeliverableMethodologyId(deliverable.methodology_id);
    setEditingDeliverable(deliverable);
    setIsDeliverableDialogOpen(true);
  };

  const handleCreateTask = (deliverableId: string) => {
    setTaskDeliverableId(deliverableId);
    setEditingTask(null);
    setIsTaskDialogOpen(true);
  };

  const handleEditTask = (task: Task) => {
    setTaskDeliverableId(task.category_id);
    setEditingTask(task);
    setIsTaskDialogOpen(true);
  };

  const handleEditAgent = async (agentId: string) => {
    const { data, error } = await supabase.from("agents").select("*").eq("id", agentId).single();
    if (error || !data) {
      toast({ title: "Error loading agent", variant: "destructive" });
      return;
    }
    setEditingAgent(data);
    setIsAgentDialogOpen(true);
  };

  const getColorScheme = (index: number) => METHODOLOGY_COLORS[index % METHODOLOGY_COLORS.length];

  const getAvailableAgentsForTask = (task: Task) => {
    const existingIds = new Set(task.stage_agents.map(sa => sa.agent_id));
    return (allAgentsList || []).filter(a => !existingIds.has(a.id));
  };

  // ============= RENDER MOVE DELIVERABLE BUTTON =============

  const renderMoveDeliverableButton = (deliverable: Deliverable, size: "sm" | "icon" = "icon") => {
    const destinations = [
      { id: null as string | null, name: "None (Standalone)" },
      ...methodologies
        .filter(m => m.id !== deliverable.methodology_id)
        .map(m => ({ id: m.id as string | null, name: m.name })),
    ];

    return (
      <Popover>
        <PopoverTrigger asChild>
          <Button variant="ghost" size="icon" className={size === "icon" ? "h-8 w-8" : "h-6 w-6"} onClick={(e) => e.stopPropagation()}>
            <ArrowRightLeft className={size === "icon" ? "w-3.5 h-3.5" : "w-2.5 h-2.5"} />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-64 p-0" align="end" onClick={(e) => e.stopPropagation()}>
          <div className="px-3 py-2 border-b">
            <p className="text-xs font-semibold text-muted-foreground">Move to Methodology</p>
          </div>
          <ScrollArea className="max-h-48">
            <div className="p-1.5 space-y-0.5">
              {destinations.map((dest) => (
                <button
                  key={dest.id ?? "none"}
                  className={cn(
                    "w-full flex items-center gap-2.5 px-2.5 py-2 rounded-md hover:bg-muted/60 transition-colors text-left text-sm",
                    dest.id === null && !deliverable.methodology_id && "bg-muted/40 font-medium",
                    dest.id !== null && dest.id === deliverable.methodology_id && "bg-muted/40 font-medium"
                  )}
                  disabled={dest.id === deliverable.methodology_id || (dest.id === null && !deliverable.methodology_id)}
                  onClick={() => {
                    moveDeliverableMutation.mutate({ deliverableId: deliverable.id, methodologyId: dest.id });
                  }}
                >
                  {dest.id ? (
                    <div className="w-5 h-5 rounded flex items-center justify-center shrink-0" style={{ backgroundColor: methodologies.find(m => m.id === dest.id)?.color || "#6366f1" }}>
                      <Package className="w-3 h-3 text-white" />
                    </div>
                  ) : (
                    <Unlink className="w-5 h-5 text-muted-foreground shrink-0" />
                  )}
                  <span className="truncate">{dest.name}</span>
                </button>
              ))}
            </div>
          </ScrollArea>
        </PopoverContent>
      </Popover>
    );
  };

  // ============= RENDER ADD AGENT BUTTON =============

  const renderAddAgentButton = (task: Task, size: "sm" | "xs" = "sm") => {
    const isOpen = addAgentTaskId === task.id;
    const available = getAvailableAgentsForTask(task);
    const filteredAgents = agentSearchTerm.trim()
      ? available.filter(a => a.name.toLowerCase().includes(agentSearchTerm.trim().toLowerCase()))
      : available;

    return (
      <Popover open={isOpen} onOpenChange={(open) => { setAddAgentTaskId(open ? task.id : null); if (!open) setAgentSearchTerm(""); }}>
        <PopoverTrigger asChild>
          <Button
            variant="ghost"
            size="sm"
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
                {available.length === 0 ? "All agents already added" : "No agents found"}
              </div>
            ) : (
              <div className="p-1.5 space-y-0.5">
                {filteredAgents.map((agent) => (
                  <button
                    key={agent.id}
                    className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-md hover:bg-muted/60 transition-colors text-left"
                    onClick={() => {
                      addAgentToTaskMutation.mutate({
                        stageId: task.id,
                        agentId: agent.id,
                        orderIndex: task.stage_agents.length,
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

  // ============= RENDER AGENT ITEM (reusable) =============

  const renderAgentItem = (sa: StageAgent, task: Task, parentColor: string, showIndex?: string) => (
    <SortableAgentItem key={sa.id} id={sa.id} isPlus={sa.agent.is_plus}>
      {showIndex && <span className="text-xs font-mono text-muted-foreground w-8 shrink-0">{showIndex}</span>}
      <div
        className="w-7 h-7 rounded-lg flex items-center justify-center overflow-hidden shrink-0 shadow-sm"
        style={{ backgroundColor: sa.agent.color || parentColor || "#6366f1" }}
      >
        {sa.agent.icone_url ? (
          <img src={sa.agent.icone_url} alt={sa.agent.name} className="w-full h-full object-cover" />
        ) : (
          <span className="text-white text-xs font-bold">{sa.agent.name.charAt(0)}</span>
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
            {sa.agent.plus_dependencies?.length > 0 ? (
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
      <Badge variant="outline" className="text-[10px] shrink-0">{sa.agent.category}</Badge>
      <div className="flex gap-0.5 ml-auto shrink-0 opacity-0 group-hover:opacity-100 transition-opacity">
        <Tooltip>
          <TooltipTrigger asChild>
            <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => handleEditAgent(sa.agent.id)}>
              <Pencil className="w-2.5 h-2.5" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Edit Agent</TooltipContent>
        </Tooltip>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost" size="icon"
              className="h-6 w-6 text-destructive hover:text-destructive"
              onClick={() => setDeleteTarget({ type: "stage_agent", id: sa.id, name: `${sa.agent.name} from ${task.name}` })}
            >
              <Trash2 className="w-2.5 h-2.5" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Remove Agent</TooltipContent>
        </Tooltip>
      </div>
    </SortableAgentItem>
  );

  // ============= RENDER TASK CARD (Tree) =============

  const renderTaskTree = (task: Task, parentColor: string, taskIndex: number) => {
    const isExpanded = expandedTasks.has(task.id);
    const sortedAgents = [...task.stage_agents].sort((a, b) => a.order_index - b.order_index);

    return (
      <SortableStageItem key={task.id} id={task.id}>
        <div className="absolute left-[13px] top-[22px] z-[2]">
          <div className="w-3 h-3 rounded-full border-2 border-card" style={{ backgroundColor: parentColor || "#6366f1" }} />
        </div>
        <div className="ml-10">
          <div className="border rounded-xl bg-background overflow-hidden shadow-card hover:shadow-card-hover transition-all duration-200 group">
            <div
              className="flex items-center justify-between px-4 py-3 cursor-pointer select-none hover:bg-muted/20 transition-colors"
              onClick={() => toggleTask(task.id)}
            >
              <div className="flex items-center gap-3 flex-1 min-w-0">
                <ChevronRight className={cn("w-4 h-4 transition-transform duration-200 shrink-0 text-muted-foreground", isExpanded && "rotate-90")} />
                <div className="w-8 h-8 rounded-full flex items-center justify-center shrink-0 text-white font-bold text-sm shadow-md ring-2 ring-background" style={{ backgroundColor: parentColor || "#6366f1" }}>
                  {taskIndex + 1}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h5 className="font-semibold text-sm text-foreground">{task.name}</h5>
                    <Badge variant={task.status === "active" ? "default" : "secondary"} className="text-[10px] px-2 py-0.5 font-medium">
                      {task.status === "active" ? "Active" : "Inactive"}
                    </Badge>
                    {task.estimated_duration && <span className="text-xs text-muted-foreground">{task.estimated_duration}</span>}
                    {sortedAgents.length > 0 && (
                      <span className="text-xs text-muted-foreground flex items-center gap-1">
                        <Bot className="w-3.5 h-3.5" /> {sortedAgents.length}
                      </span>
                    )}
                  </div>
                  {task.description && <p className="text-xs text-muted-foreground mt-0.5 line-clamp-1">{task.description}</p>}
                </div>
              </div>
              <div className="flex gap-1 ml-3 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity" onClick={(e) => e.stopPropagation()}>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => handleEditTask(task)}>
                      <Pencil className="w-3.5 h-3.5" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>Edit Task</TooltipContent>
                </Tooltip>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive hover:text-destructive" onClick={() => setDeleteTarget({ type: "task", id: task.id, name: task.name })}>
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>Delete Task</TooltipContent>
                </Tooltip>
              </div>
            </div>

            {/* Agents expanded */}
            {isExpanded && (
              <div className="border-t bg-muted/5 px-4 py-3.5">
                <p className="text-[11px] font-semibold text-muted-foreground mb-2.5 uppercase tracking-wider flex items-center gap-1.5">
                  <Bot className="w-3.5 h-3.5" /> Agents{sortedAgents.length > 0 ? " — Drag to reorder" : ""}
                </p>
                {sortedAgents.length > 0 && (
                  <DndContext sensors={sensors} collisionDetection={closestCenter} modifiers={[restrictToVerticalAxis]} onDragEnd={(e) => handleAgentDragEnd(e, task.stage_agents)}>
                    <SortableContext items={sortedAgents.map(sa => sa.id)} strategy={verticalListSortingStrategy}>
                      <div className="space-y-2">
                        {sortedAgents.map((sa, aIdx) => renderAgentItem(sa, task, parentColor, `${taskIndex + 1}.${aIdx + 1}`))}
                      </div>
                    </SortableContext>
                  </DndContext>
                )}
                <div className="mt-2.5">{renderAddAgentButton(task, "sm")}</div>
              </div>
            )}
          </div>
        </div>
      </SortableStageItem>
    );
  };

  // ============= RENDER DELIVERABLE (Tree) =============

  const renderDeliverableTree = (deliverable: Deliverable, parentColor: string, delIndex: number) => {
    const isExpanded = expandedDeliverables.has(deliverable.id);
    const totalAgents = deliverable.tasks.reduce((sum, t) => sum + t.stage_agents.length, 0);

    return (
      <div key={deliverable.id} className="ml-6">
        <div className="border rounded-xl bg-background overflow-hidden shadow-sm hover:shadow-md transition-all duration-200 group">
          <div
            className="flex items-center justify-between px-4 py-3 cursor-pointer select-none hover:bg-muted/20 transition-colors"
            onClick={() => toggleDeliverable(deliverable.id)}
          >
            <div className="flex items-center gap-3 flex-1 min-w-0">
              <ChevronRight className={cn("w-4 h-4 transition-transform duration-200 shrink-0 text-muted-foreground", isExpanded && "rotate-90")} />
              <div className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0 shadow-sm" style={{ backgroundColor: deliverable.color || parentColor || "#6366f1" }}>
                <FileBox className="w-4 h-4 text-white" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h4 className="font-semibold text-[15px] text-foreground">{deliverable.name}</h4>
                  <Badge variant="secondary" className="text-[10px] font-normal">
                    {deliverable.tasks.length} task{deliverable.tasks.length !== 1 ? "s" : ""}
                  </Badge>
                  {totalAgents > 0 && (
                    <Badge variant="outline" className="text-[10px] font-normal">
                      {totalAgents} agent{totalAgents !== 1 ? "s" : ""}
                    </Badge>
                  )}
                </div>
                {deliverable.description && <p className="text-xs text-muted-foreground mt-0.5 line-clamp-1">{deliverable.description}</p>}
              </div>
            </div>
            <div className="flex gap-1 ml-3 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity" onClick={(e) => e.stopPropagation()}>
              <Tooltip>
                <TooltipTrigger asChild>
                  {renderMoveDeliverableButton(deliverable)}
                </TooltipTrigger>
                <TooltipContent>Move to Methodology</TooltipContent>
              </Tooltip>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => handleEditDeliverable(deliverable)}>
                    <Pencil className="w-3.5 h-3.5" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Edit Deliverable</TooltipContent>
              </Tooltip>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive hover:text-destructive" onClick={() => setDeleteTarget({ type: "deliverable", id: deliverable.id, name: deliverable.name })}>
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Delete Deliverable</TooltipContent>
              </Tooltip>
            </div>
          </div>

          {isExpanded && (
            <div className="px-5 py-4 border-t bg-card/50">
              <div className="relative ml-4">
                {deliverable.tasks.length > 0 && (
                  <div className={cn("absolute left-[18px] top-4 bottom-12 border-l-2 border-dashed opacity-60")} style={{ borderColor: parentColor || "#6366f1" }} />
                )}
                <DndContext sensors={sensors} collisionDetection={closestCenter} modifiers={[restrictToVerticalAxis]} onDragEnd={(e) => handleTaskDragEnd(e, deliverable.tasks)}>
                  <SortableContext items={deliverable.tasks.map(t => t.id)} strategy={verticalListSortingStrategy}>
                    <div className="space-y-2.5">
                      {deliverable.tasks.length === 0 && (
                        <div className="text-sm text-muted-foreground text-center py-8 border-2 border-dashed rounded-xl bg-muted/10">
                          No tasks yet. Add a task to start building this deliverable.
                        </div>
                      )}
                      {deliverable.tasks.map((task, tIdx) => renderTaskTree(task, parentColor, tIdx))}
                    </div>
                  </SortableContext>
                </DndContext>
                <div className="ml-10 mt-3">
                  <Button variant="outline" size="sm" className="w-full border-dashed h-9 rounded-xl text-muted-foreground hover:text-foreground" onClick={() => handleCreateTask(deliverable.id)}>
                    <Plus className="w-4 h-4 mr-2" /> Add Task
                  </Button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  };

  // ============= STATS =============

  const totalDeliverables = filtered.methodologies.reduce((s, m) => s + m.deliverables.length, 0) + filtered.orphanDeliverables.length;
  const totalTasks = filtered.methodologies.reduce((s, m) => s + m.deliverables.reduce((s2, d) => s2 + d.tasks.length, 0), 0)
    + filtered.orphanDeliverables.reduce((s, d) => s + d.tasks.length, 0)
    + filtered.freeTasks.length;
  const totalAgents = filtered.methodologies.reduce((s, m) => s + m.deliverables.reduce((s2, d) => s2 + d.tasks.reduce((s3, t) => s3 + t.stage_agents.length, 0), 0), 0)
    + filtered.orphanDeliverables.reduce((s, d) => s + d.tasks.reduce((s2, t) => s2 + t.stage_agents.length, 0), 0)
    + filtered.freeTasks.reduce((s, t) => s + t.stage_agents.length, 0);

  // ============= RENDER =============

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-16">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 border-2 border-primary border-t-transparent rounded-full animate-spin" />
          <span className="text-sm text-muted-foreground">Loading hierarchy...</span>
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
              placeholder="Search methodologies, deliverables, tasks or agents..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-10"
            />
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <div className="flex items-center border rounded-lg overflow-hidden">
              <Button variant={viewMode === "tree" ? "default" : "ghost"} size="sm" className="rounded-none h-8 px-3" onClick={() => setViewMode("tree")}>
                <List className="w-3.5 h-3.5 mr-1.5" /> Tree
              </Button>
              <Button variant={viewMode === "workflow" ? "default" : "ghost"} size="sm" className="rounded-none h-8 px-3" onClick={() => setViewMode("workflow")}>
                <LayoutGrid className="w-3.5 h-3.5 mr-1.5" /> Workflow
              </Button>
            </div>
            <Button variant="outline" size="sm" className="h-8" onClick={expandAll}>
              <Eye className="w-3.5 h-3.5 mr-1.5" /> Expand
            </Button>
            <Button variant="outline" size="sm" className="h-8" onClick={collapseAll}>
              <EyeOff className="w-3.5 h-3.5 mr-1.5" /> Collapse
            </Button>
            <Button variant="outline" size="sm" className="h-8" onClick={() => { setEditingAgent(null); setIsAgentDialogOpen(true); }}>
              <Bot className="w-3.5 h-3.5 mr-1.5" /> New Agent
            </Button>
            <Button size="sm" className="h-8" onClick={() => { setEditingMethodology(null); setIsMethodologyDialogOpen(true); }}>
              <Plus className="w-3.5 h-3.5 mr-1.5" /> New Methodology
            </Button>
          </div>
        </div>

        {/* ============= STATS BAR ============= */}
        {(filtered.methodologies.length > 0 || totalDeliverables > 0 || totalTasks > 0) && (
          <div className="flex items-center gap-6 text-sm text-muted-foreground flex-wrap">
            <span className="flex items-center gap-1.5">
              <Package className="w-4 h-4" />
              <strong className="text-foreground">{filtered.methodologies.length}</strong> methodologies
            </span>
            <span className="flex items-center gap-1.5">
              <FileBox className="w-4 h-4" />
              <strong className="text-foreground">{totalDeliverables}</strong> deliverables
            </span>
            <span className="flex items-center gap-1.5">
              <Layers className="w-4 h-4" />
              <strong className="text-foreground">{totalTasks}</strong> tasks
            </span>
            <span className="flex items-center gap-1.5">
              <Bot className="w-4 h-4" />
              <strong className="text-foreground">{totalAgents}</strong> agents
            </span>
          </div>
        )}

        {/* ============= EMPTY STATE ============= */}
        {filtered.methodologies.length === 0 && filtered.orphanDeliverables.length === 0 && filtered.freeTasks.length === 0 && (
          <div className="text-center py-16 border-2 border-dashed rounded-xl bg-muted/20">
            <Package className="w-14 h-14 mx-auto mb-4 text-muted-foreground/50" />
            <h3 className="text-lg font-semibold mb-2">No methodologies yet</h3>
            <p className="text-muted-foreground mb-6 max-w-md mx-auto">
              Create your first methodology to organize deliverables and tasks into a powerful execution framework.
            </p>
            <Button onClick={() => { setEditingMethodology(null); setIsMethodologyDialogOpen(true); }}>
              <Plus className="w-4 h-4 mr-2" /> Create Methodology
            </Button>
          </div>
        )}

        {/* ============= TREE VIEW ============= */}
        {viewMode === "tree" && (
          <div className="space-y-4">
            {filtered.methodologies.map((methodology, mIndex) => {
              const colors = getColorScheme(mIndex);
              const isExpanded = expandedMethodologies.has(methodology.id);
              const mTotalDeliverables = methodology.deliverables.length;
              const mTotalTasks = methodology.deliverables.reduce((s, d) => s + d.tasks.length, 0);

              return (
                <div key={methodology.id} className={cn("rounded-xl border overflow-hidden transition-all duration-200", colors.border)}>
                  {/* LEVEL 1: Methodology */}
                  <div
                    className={cn("bg-gradient-to-r px-5 py-4 cursor-pointer select-none transition-colors", colors.bg, "hover:opacity-90")}
                    onClick={() => toggleMethodology(methodology.id)}
                  >
                    <div className="flex items-center gap-4">
                      <ChevronRight className={cn("w-5 h-5 transition-transform duration-200 shrink-0", colors.text, isExpanded && "rotate-90")} />
                      <div className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0 shadow-sm" style={{ backgroundColor: methodology.color || "#6366f1" }}>
                        <Package className="w-5 h-5 text-white" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2.5 flex-wrap">
                          <h3 className={cn("font-bold text-lg", colors.text)}>{methodology.name}</h3>
                          <Badge variant="secondary" className="text-xs font-normal">{mTotalDeliverables} deliverable{mTotalDeliverables !== 1 ? "s" : ""}</Badge>
                          {mTotalTasks > 0 && <Badge variant="outline" className="text-xs font-normal">{mTotalTasks} task{mTotalTasks !== 1 ? "s" : ""}</Badge>}
                        </div>
                        {methodology.description && <p className="text-sm text-muted-foreground mt-0.5 line-clamp-1">{methodology.description}</p>}
                      </div>
                      <div className="flex gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => { setEditingMethodology(methodology); setIsMethodologyDialogOpen(true); }}>
                              <Pencil className="w-3.5 h-3.5" />
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent>Edit Methodology</TooltipContent>
                        </Tooltip>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive hover:text-destructive" onClick={() => setDeleteTarget({ type: "methodology", id: methodology.id, name: methodology.name })}>
                              <Trash2 className="w-3.5 h-3.5" />
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent>Delete Methodology</TooltipContent>
                        </Tooltip>
                      </div>
                    </div>
                  </div>

                  {/* Expanded: Deliverables */}
                  {isExpanded && (
                    <div className="px-6 py-5 bg-card/50 space-y-3">
                      {methodology.deliverables.length === 0 && (
                        <div className="text-sm text-muted-foreground text-center py-10 border-2 border-dashed rounded-xl bg-muted/10">
                          No deliverables yet. Add a deliverable to start building this methodology.
                        </div>
                      )}
                      {methodology.deliverables.map((deliverable, dIdx) => renderDeliverableTree(deliverable, methodology.color || "#6366f1", dIdx))}
                      <div className="ml-6 mt-3">
                        <Button variant="outline" size="sm" className="w-full border-dashed h-10 rounded-xl text-muted-foreground hover:text-foreground" onClick={() => handleCreateDeliverable(methodology.id)}>
                          <Plus className="w-4 h-4 mr-2" /> Add Deliverable
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}

            {/* Orphan Deliverables */}
            {filtered.orphanDeliverables.length > 0 && (
              <div className="rounded-xl border border-dashed border-muted-foreground/30 overflow-hidden">
                <div className="bg-muted/30 px-5 py-3">
                  <div className="flex items-center gap-3">
                    <Unlink className="w-5 h-5 text-muted-foreground" />
                    <h3 className="font-semibold text-base text-muted-foreground">Standalone Deliverables</h3>
                    <Badge variant="secondary" className="text-xs">{filtered.orphanDeliverables.length}</Badge>
                  </div>
                </div>
                <div className="p-5 space-y-3">
                  {filtered.orphanDeliverables.map((d, idx) => renderDeliverableTree(d, "#6366f1", idx))}
                </div>
              </div>
            )}

            {/* Free Tasks */}
            {filtered.freeTasks.length > 0 && (
              <div className="rounded-xl border border-dashed border-muted-foreground/30 overflow-hidden">
                <div className="bg-muted/30 px-5 py-3">
                  <div className="flex items-center gap-3">
                    <Bot className="w-5 h-5 text-muted-foreground" />
                    <h3 className="font-semibold text-base text-muted-foreground">Free Tasks</h3>
                    <Badge variant="secondary" className="text-xs">{filtered.freeTasks.length}</Badge>
                    <span className="text-xs text-muted-foreground ml-1">Tasks not assigned to any deliverable</span>
                  </div>
                </div>
                <div className="p-5">
                  <div className="relative ml-4">
                    {filtered.freeTasks.length > 1 && (
                      <div className="absolute left-[18px] top-4 bottom-12 border-l-2 border-dashed opacity-40 border-muted-foreground" />
                    )}
                    <div className="space-y-2.5">
                      {filtered.freeTasks.map((task, tIdx) => renderTaskTree(task, "#6366f1", tIdx))}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ============= WORKFLOW VIEW ============= */}
        {viewMode === "workflow" && (
          <div className="space-y-6">
            {filtered.methodologies.map((methodology, mIndex) => {
              const colors = getColorScheme(mIndex);

              return (
                <div key={methodology.id} className={cn("rounded-xl border overflow-hidden", colors.border)}>
                  {/* Methodology header */}
                  <div className={cn("bg-gradient-to-r px-5 py-3", colors.bg)}>
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0" style={{ backgroundColor: methodology.color || "#6366f1" }}>
                        <Package className="w-4 h-4 text-white" />
                      </div>
                      <h3 className={cn("font-bold text-base", colors.text)}>{methodology.name}</h3>
                      {methodology.description && <span className="text-xs text-muted-foreground hidden sm:inline truncate max-w-xs">{methodology.description}</span>}
                      <div className="flex gap-1 ml-auto shrink-0">
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => handleCreateDeliverable(methodology.id)}>
                              <Plus className="w-3 h-3" />
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent>Add Deliverable</TooltipContent>
                        </Tooltip>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => { setEditingMethodology(methodology); setIsMethodologyDialogOpen(true); }}>
                              <Pencil className="w-3 h-3" />
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent>Edit Methodology</TooltipContent>
                        </Tooltip>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive hover:text-destructive" onClick={() => setDeleteTarget({ type: "methodology", id: methodology.id, name: methodology.name })}>
                              <Trash2 className="w-3 h-3" />
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent>Delete Methodology</TooltipContent>
                        </Tooltip>
                      </div>
                    </div>
                  </div>

                  {/* Deliverables as horizontal flow */}
                  <div className="p-4 bg-card overflow-x-auto">
                    {methodology.deliverables.length === 0 ? (
                      <div className="text-sm text-muted-foreground text-center py-6 border-2 border-dashed rounded-lg bg-muted/10">
                        No deliverables yet. <Button variant="link" size="sm" className="ml-1" onClick={() => handleCreateDeliverable(methodology.id)}>Add one</Button>
                      </div>
                    ) : (
                      <div className="flex gap-4 min-w-max">
                        {methodology.deliverables.map((deliverable, dIndex) => (
                          <div key={deliverable.id} className="flex items-start gap-3">
                            <div className="w-72 shrink-0">
                              {/* Deliverable card */}
                              <div className="rounded-xl border-2 overflow-hidden" style={{ borderColor: (deliverable.color || methodology.color || "#6366f1") + "40" }}>
                                <div className="px-3 py-2.5 flex items-center gap-2" style={{ backgroundColor: (deliverable.color || methodology.color || "#6366f1") + "15" }}>
                                  <FileBox className="w-4 h-4 shrink-0" style={{ color: deliverable.color || methodology.color || "#6366f1" }} />
                                  <h4 className="font-semibold text-sm truncate flex-1">{deliverable.name}</h4>
                                  <div className="flex gap-0.5 shrink-0">
                                    <Tooltip>
                                      <TooltipTrigger asChild>
                                        <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => handleCreateTask(deliverable.id)}>
                                          <Plus className="w-2.5 h-2.5" />
                                        </Button>
                                      </TooltipTrigger>
                                      <TooltipContent>Add Task</TooltipContent>
                                    </Tooltip>
                                    <Tooltip>
                                      <TooltipTrigger asChild>
                                        <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => handleEditDeliverable(deliverable)}>
                                          <Pencil className="w-2.5 h-2.5" />
                                        </Button>
                                      </TooltipTrigger>
                                      <TooltipContent>Edit Deliverable</TooltipContent>
                                    </Tooltip>
                                    <Tooltip>
                                      <TooltipTrigger asChild>
                                        <Button variant="ghost" size="icon" className="h-6 w-6 text-destructive hover:text-destructive" onClick={() => setDeleteTarget({ type: "deliverable", id: deliverable.id, name: deliverable.name })}>
                                          <Trash2 className="w-2.5 h-2.5" />
                                        </Button>
                                      </TooltipTrigger>
                                      <TooltipContent>Delete Deliverable</TooltipContent>
                                    </Tooltip>
                                  </div>
                                </div>

                                {/* Tasks inside deliverable */}
                                <div className="p-2.5 space-y-2">
                                  {deliverable.tasks.map((task, tIdx) => {
                                    const sortedAgents = [...task.stage_agents].sort((a, b) => a.order_index - b.order_index);
                                    return (
                                      <div key={task.id} className="rounded-lg border p-2.5 bg-background shadow-sm hover:shadow-md transition-shadow group">
                                        <div className="flex items-center gap-2 mb-1.5">
                                          <div className="w-6 h-6 rounded-full flex items-center justify-center text-white text-[10px] font-bold shrink-0 shadow-sm" style={{ backgroundColor: methodology.color || "#6366f1" }}>
                                            {tIdx + 1}
                                          </div>
                                          <h5 className="font-medium text-xs truncate flex-1">{task.name}</h5>
                                          <div className="flex gap-0.5 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity">
                                            <Tooltip>
                                              <TooltipTrigger asChild>
                                                <Button variant="ghost" size="icon" className="h-5 w-5" onClick={() => handleEditTask(task)}>
                                                  <Pencil className="w-2 h-2" />
                                                </Button>
                                              </TooltipTrigger>
                                              <TooltipContent>Edit Task</TooltipContent>
                                            </Tooltip>
                                            <Tooltip>
                                              <TooltipTrigger asChild>
                                                <Button variant="ghost" size="icon" className="h-5 w-5 text-destructive hover:text-destructive" onClick={() => setDeleteTarget({ type: "task", id: task.id, name: task.name })}>
                                                  <Trash2 className="w-2 h-2" />
                                                </Button>
                                              </TooltipTrigger>
                                              <TooltipContent>Delete Task</TooltipContent>
                                            </Tooltip>
                                          </div>
                                        </div>

                                        {/* Agent pills */}
                                        {sortedAgents.length > 0 && (
                                          <div className="space-y-1">
                                            {sortedAgents.map((sa) => (
                                              <div key={sa.id} className="flex items-center gap-1.5 px-1.5 py-1 rounded bg-muted/30 group/agent">
                                                <div className="w-4 h-4 rounded flex items-center justify-center overflow-hidden shrink-0" style={{ backgroundColor: sa.agent.color || "#6366f1" }}>
                                                  {sa.agent.icone_url ? (
                                                    <img src={sa.agent.icone_url} alt="" className="w-full h-full object-cover" />
                                                  ) : (
                                                    <span className="text-white text-[8px] font-bold">{sa.agent.name.charAt(0)}</span>
                                                  )}
                                                </div>
                                                <span className="text-[10px] truncate flex-1">{sa.agent.name}</span>
                                                {sa.agent.is_plus && (
                                                  <Badge className="text-[7px] px-0.5 py-0 bg-amber-500/15 text-amber-600 border-amber-500/30 dark:text-amber-400 shrink-0">
                                                    <Zap className="w-1.5 h-1.5" />
                                                  </Badge>
                                                )}
                                                <div className="flex gap-0.5 shrink-0 opacity-0 group-hover/agent:opacity-100 transition-opacity">
                                                  <Button variant="ghost" size="icon" className="h-4 w-4" onClick={() => handleEditAgent(sa.agent.id)}>
                                                    <Pencil className="w-1.5 h-1.5" />
                                                  </Button>
                                                  <Button variant="ghost" size="icon" className="h-4 w-4 text-destructive hover:text-destructive" onClick={() => setDeleteTarget({ type: "stage_agent", id: sa.id, name: `${sa.agent.name} from ${task.name}` })}>
                                                    <Trash2 className="w-1.5 h-1.5" />
                                                  </Button>
                                                </div>
                                              </div>
                                            ))}
                                          </div>
                                        )}
                                        <div className="mt-1.5">{renderAddAgentButton(task, "xs")}</div>
                                      </div>
                                    );
                                  })}
                                  {deliverable.tasks.length === 0 && (
                                    <div className="text-center py-4 text-[10px] text-muted-foreground border border-dashed rounded-lg">
                                      No tasks
                                    </div>
                                  )}
                                  <Button variant="ghost" size="sm" className="w-full h-7 text-[10px] border border-dashed text-muted-foreground" onClick={() => handleCreateTask(deliverable.id)}>
                                    <Plus className="w-3 h-3 mr-1" /> Add Task
                                  </Button>
                                </div>
                              </div>
                            </div>
                            {dIndex < methodology.deliverables.length - 1 && (
                              <div className="flex items-center pt-12 shrink-0">
                                <ChevronRight className={cn("w-5 h-5", colors.text)} />
                              </div>
                            )}
                          </div>
                        ))}
                        <div className="flex items-start shrink-0">
                          <Button variant="outline" className="w-40 h-full min-h-[120px] border-dashed rounded-xl text-muted-foreground hover:text-foreground flex flex-col gap-2" onClick={() => handleCreateDeliverable(methodology.id)}>
                            <Plus className="w-5 h-5" />
                            <span className="text-xs">Add Deliverable</span>
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}

            {/* Orphan deliverables in workflow */}
            {filtered.orphanDeliverables.length > 0 && (
              <div className="rounded-xl border border-dashed border-muted-foreground/30 overflow-hidden">
                <div className="bg-muted/30 px-5 py-3 flex items-center gap-3">
                  <Unlink className="w-5 h-5 text-muted-foreground" />
                  <h3 className="font-semibold text-base text-muted-foreground">Standalone Deliverables</h3>
                </div>
                <div className="p-4 overflow-x-auto">
                  <div className="flex gap-4 min-w-max">
                    {filtered.orphanDeliverables.map((d) => (
                      <div key={d.id} className="w-64 shrink-0 rounded-xl border p-3 bg-background">
                        <div className="flex items-center gap-2 mb-2">
                          <FileBox className="w-4 h-4 text-muted-foreground" />
                          <h4 className="font-semibold text-sm truncate flex-1">{d.name}</h4>
                        </div>
                        <Badge variant="secondary" className="text-[10px]">{d.tasks.length} tasks</Badge>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Free tasks in workflow */}
            {filtered.freeTasks.length > 0 && (
              <div className="rounded-xl border border-dashed border-muted-foreground/30 overflow-hidden">
                <div className="bg-muted/30 px-5 py-3 flex items-center gap-3">
                  <Bot className="w-5 h-5 text-muted-foreground" />
                  <h3 className="font-semibold text-base text-muted-foreground">Free Tasks</h3>
                  <Badge variant="secondary" className="text-xs">{filtered.freeTasks.length}</Badge>
                </div>
                <div className="p-4 overflow-x-auto">
                  <div className="flex gap-3 min-w-max flex-wrap">
                    {filtered.freeTasks.map((task) => {
                      const sortedAgents = [...task.stage_agents].sort((a, b) => a.order_index - b.order_index);
                      return (
                        <div key={task.id} className="w-56 shrink-0 rounded-xl border p-3 bg-background shadow-sm group">
                          <div className="flex items-center gap-2 mb-2">
                            <h5 className="font-medium text-sm truncate flex-1">{task.name}</h5>
                            <div className="flex gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                              <Button variant="ghost" size="icon" className="h-5 w-5" onClick={() => handleEditTask(task)}>
                                <Pencil className="w-2 h-2" />
                              </Button>
                              <Button variant="ghost" size="icon" className="h-5 w-5 text-destructive hover:text-destructive" onClick={() => setDeleteTarget({ type: "task", id: task.id, name: task.name })}>
                                <Trash2 className="w-2 h-2" />
                              </Button>
                            </div>
                          </div>
                          {sortedAgents.length > 0 && (
                            <div className="space-y-1 mb-2">
                              {sortedAgents.map(sa => (
                                <div key={sa.id} className="flex items-center gap-1.5 text-[10px]">
                                  <div className="w-4 h-4 rounded flex items-center justify-center" style={{ backgroundColor: sa.agent.color || "#6366f1" }}>
                                    <span className="text-white text-[7px] font-bold">{sa.agent.name.charAt(0)}</span>
                                  </div>
                                  <span className="truncate">{sa.agent.name}</span>
                                </div>
                              ))}
                            </div>
                          )}
                          {renderAddAgentButton(task, "xs")}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ============= DIALOGS ============= */}

        <MethodologyFormDialog
          isOpen={isMethodologyDialogOpen}
          onClose={() => {
            setIsMethodologyDialogOpen(false);
            setEditingMethodology(null);
            queryClient.invalidateQueries({ queryKey: ["methodologies-full-hierarchy"] });
          }}
          methodology={editingMethodology}
        />

        <StageCategoryFormDialog
          isOpen={isDeliverableDialogOpen}
          onClose={() => {
            setIsDeliverableDialogOpen(false);
            setEditingDeliverable(null);
            setDeliverableMethodologyId(null);
            queryClient.invalidateQueries({ queryKey: ["methodologies-full-hierarchy"] });
          }}
          category={editingDeliverable}
          defaultMethodologyId={deliverableMethodologyId}
        />

        <StageFormDialog
          isOpen={isTaskDialogOpen}
          onClose={() => {
            setIsTaskDialogOpen(false);
            setEditingTask(null);
            setTaskDeliverableId(null);
            queryClient.invalidateQueries({ queryKey: ["methodologies-full-hierarchy"] });
          }}
          stage={editingTask}
          defaultCategoryId={taskDeliverableId}
        />

        <AgentFormDialog
          isOpen={isAgentDialogOpen}
          onClose={() => {
            setIsAgentDialogOpen(false);
            setEditingAgent(null);
            queryClient.invalidateQueries({ queryKey: ["methodologies-full-hierarchy"] });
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
              <AlertDialogAction onClick={handleDeleteConfirm} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
                Delete
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </TooltipProvider>
  );
}
