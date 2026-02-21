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
  horizontalListSortingStrategy,
} from "@dnd-kit/sortable";
import { restrictToVerticalAxis, restrictToHorizontalAxis } from "@dnd-kit/modifiers";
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
  Package,
  FileBox,
  Unlink,
  ArrowRightLeft,
  GripVertical,
  GripHorizontal,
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
import { AgentFormDialog } from "./AgentFormDialog";
import { SortableStageItem } from "./SortableStageItem";
import { SortableDeliverableItem } from "./SortableDeliverableItem";
import { SortableAgentItem } from "./SortableAgentItem";
import { cn } from "@/lib/utils";

// ============= TYPES =============

interface TaskAgent {
  id: string;
  name: string;
  icon: string | null;
  color: string | null;
  icone_url: string | null;
  is_plus: boolean;
  plus_dependencies: string[];
  status: string;
  category: string;
  description: string | null;
}

interface StageAgent {
  id: string;
  stage_id: string;
  agent_id: string;
  order_index: number;
  agent: TaskAgent;
}

interface Deliverable {
  id: string;
  name: string;
  description: string | null;
  color: string | null;
  icon: string | null;
  order_index: number;
  methodology_id: string | null;
  tasks: StageAgent[];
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

  // Methodology dialog
  const [isMethodologyDialogOpen, setIsMethodologyDialogOpen] = useState(false);
  const [editingMethodology, setEditingMethodology] = useState<any>(null);

  // Deliverable dialog (stage_categories)
  const [isDeliverableDialogOpen, setIsDeliverableDialogOpen] = useState(false);
  const [editingDeliverable, setEditingDeliverable] = useState<any>(null);
  const [deliverableMethodologyId, setDeliverableMethodologyId] = useState<string | null>(null);

  // Agent/Task dialog
  const [isAgentDialogOpen, setIsAgentDialogOpen] = useState(false);
  const [editingAgent, setEditingAgent] = useState<any>(null);

  // Delete
  const [deleteTarget, setDeleteTarget] = useState<{ type: string; id: string; name: string } | null>(null);

  // Add task popover
  const [addTaskDeliverableId, setAddTaskDeliverableId] = useState<string | null>(null);
  const [taskSearchTerm, setTaskSearchTerm] = useState("");

  const { toast } = useToast();
  const queryClient = useQueryClient();

  // ============= DATA FETCHING =============

  const { data: hierarchyData, isLoading } = useQuery({
    queryKey: ["methodologies-full-hierarchy"],
    queryFn: async () => {
      const [methRes, catRes, stagesRes, saRes] = await Promise.all([
        supabase.from("methodologies").select("*").order("order_index"),
        supabase.from("stage_categories").select("*").order("order_index"),
        supabase.from("stages").select("id, name, description, category_id, order_index, estimated_duration, agent_id, status").order("order_index"),
        supabase.from("stage_agents").select("id, stage_id, agent_id, order_index, agent:agents(id, name, icon, color, icone_url, is_plus, plus_dependencies, status, category, description)").order("order_index"),
      ]);

      if (methRes.error) throw methRes.error;
      if (catRes.error) throw catRes.error;
      if (stagesRes.error) throw stagesRes.error;
      if (saRes.error) throw saRes.error;

      const stageToCategoryMap = new Map<string, string | null>();
      (stagesRes.data || []).forEach((s: any) => {
        stageToCategoryMap.set(s.id, s.category_id);
      });

      const allTasks: StageAgent[] = (saRes.data || [])
        .filter((sa: any) => sa.agent)
        .map((sa: any) => ({
          ...sa,
          _category_id: stageToCategoryMap.get(sa.stage_id) || null,
        }));

      const allDeliverables: Deliverable[] = (catRes.data || []).map((cat: any) => ({
        ...cat,
        tasks: allTasks
          .filter((t: any) => t._category_id === cat.id)
          .sort((a, b) => a.order_index - b.order_index),
      }));

      const methodologies: MethodologyData[] = (methRes.data || []).map((m: any) => ({
        ...m,
        deliverables: allDeliverables
          .filter(d => d.methodology_id === m.id)
          .sort((a, b) => a.order_index - b.order_index),
      }));

      const orphanDeliverables = allDeliverables
        .filter(d => !d.methodology_id)
        .sort((a, b) => a.order_index - b.order_index);

      const freeTasks = allTasks
        .filter((t: any) => !t._category_id)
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
    const addTasks = (tasks: StageAgent[]) => tasks.forEach(t => map.set(t.agent.id, t.agent.name));
    methodologies.forEach(m => m.deliverables.forEach(d => addTasks(d.tasks)));
    orphanDeliverables.forEach(d => addTasks(d.tasks));
    addTasks(freeTasks);
    return map;
  }, [methodologies, freeTasks, orphanDeliverables]);

  // ============= ALL AGENTS LIST =============
  const { data: allAgentsList } = useQuery({
    queryKey: ["all-agents-list"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("agents")
        .select("id, name, icon, color, icone_url, is_plus, category, status, description")
        .eq("status", "active")
        .order("name");
      if (error) throw error;
      return data || [];
    },
  });

  // ============= MUTATIONS =============

  const addTaskMutation = useMutation({
    mutationFn: async ({ deliverableId, agentId }: { deliverableId: string; agentId: string }) => {
      const { data: existingStages } = await supabase
        .from("stages")
        .select("id")
        .eq("category_id", deliverableId)
        .limit(1);

      let stageId: string;
      if (existingStages && existingStages.length > 0) {
        stageId = existingStages[0].id;
      } else {
        const { data: newStage, error: stageError } = await supabase
          .from("stages")
          .insert({ name: "Tasks Container", category_id: deliverableId, order_index: 0, status: "active" })
          .select("id")
          .single();
        if (stageError) throw stageError;
        stageId = newStage.id;
      }

      const { data: existingAgents } = await supabase
        .from("stage_agents")
        .select("order_index")
        .eq("stage_id", stageId)
        .order("order_index", { ascending: false })
        .limit(1);

      const nextOrder = existingAgents && existingAgents.length > 0 ? existingAgents[0].order_index + 1 : 0;

      const { error } = await supabase.from("stage_agents").insert({
        stage_id: stageId,
        agent_id: agentId,
        order_index: nextOrder,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["methodologies-full-hierarchy"] });
      toast({ title: "Task added to deliverable" });
      setAddTaskDeliverableId(null);
      setTaskSearchTerm("");
    },
    onError: (error: any) => {
      toast({ title: "Error adding task", description: error.message, variant: "destructive" });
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

  const removeTaskMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("stage_agents").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["methodologies-full-hierarchy"] });
      toast({ title: "Task removed" });
    },
  });

  const reorderTaskMutation = useMutation({
    mutationFn: async ({ id, newIndex }: { id: string; newIndex: number }) => {
      const { error } = await supabase.from("stage_agents").update({ order_index: newIndex }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["methodologies-full-hierarchy"] });
    },
  });

  const reorderDeliverableMutation = useMutation({
    mutationFn: async ({ id, newIndex }: { id: string; newIndex: number }) => {
      const { error } = await supabase.from("stage_categories").update({ order_index: newIndex }).eq("id", id);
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

  // ============= DND =============

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const handleTaskDragEnd = useCallback((event: DragEndEvent, tasks: StageAgent[]) => {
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

  const handleDeliverableDragEnd = useCallback((event: DragEndEvent, deliverables: Deliverable[]) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const sorted = [...deliverables].sort((a, b) => a.order_index - b.order_index);
    const oldIdx = sorted.findIndex(d => d.id === active.id);
    const newIdx = sorted.findIndex(d => d.id === over.id);
    if (oldIdx === -1 || newIdx === -1) return;
    const reordered = [...sorted];
    const [moved] = reordered.splice(oldIdx, 1);
    reordered.splice(newIdx, 0, moved);
    reordered.forEach((d, idx) => {
      if (d.order_index !== idx) reorderDeliverableMutation.mutate({ id: d.id, newIndex: idx });
    });
  }, [reorderDeliverableMutation]);

  // ============= FILTER =============

  const filtered = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return { methodologies, freeTasks, orphanDeliverables };

    const filterTasks = (tasks: StageAgent[]) =>
      tasks.filter(t => t.agent.name.toLowerCase().includes(q));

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

  const expandAll = () => {
    setExpandedMethodologies(new Set(filtered.methodologies.map(m => m.id)));
    setExpandedDeliverables(new Set([
      ...filtered.methodologies.flatMap(m => m.deliverables.map(d => d.id)),
      ...filtered.orphanDeliverables.map(d => d.id),
    ]));
  };

  const collapseAll = () => {
    setExpandedMethodologies(new Set());
    setExpandedDeliverables(new Set());
  };

  // ============= HANDLERS =============

  const handleDeleteConfirm = () => {
    if (!deleteTarget) return;
    if (deleteTarget.type === "methodology") deleteMethodologyMutation.mutate(deleteTarget.id);
    if (deleteTarget.type === "deliverable") deleteDeliverableMutation.mutate(deleteTarget.id);
    if (deleteTarget.type === "task") removeTaskMutation.mutate(deleteTarget.id);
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

  const getAvailableAgentsForDeliverable = (deliverable: Deliverable) => {
    const existingIds = new Set(deliverable.tasks.map(t => t.agent_id));
    return (allAgentsList || []).filter(a => !existingIds.has(a.id));
  };

  // ============= RENDER MOVE DELIVERABLE BUTTON =============

  const renderMoveDeliverableButton = (deliverable: Deliverable) => {
    const destinations = [
      { id: null as string | null, name: "None (Standalone)" },
      ...methodologies
        .filter(m => m.id !== deliverable.methodology_id)
        .map(m => ({ id: m.id as string | null, name: m.name })),
    ];

    return (
      <Popover>
        <PopoverTrigger asChild>
          <Button variant="ghost" size="icon" className="h-8 w-8" onClick={(e) => e.stopPropagation()}>
            <ArrowRightLeft className="w-3.5 h-3.5" />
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
                    (dest.id === null && !deliverable.methodology_id) && "bg-muted/40 font-medium",
                    (dest.id !== null && dest.id === deliverable.methodology_id) && "bg-muted/40 font-medium"
                  )}
                  disabled={dest.id === deliverable.methodology_id || (dest.id === null && !deliverable.methodology_id)}
                  onClick={() => moveDeliverableMutation.mutate({ deliverableId: deliverable.id, methodologyId: dest.id })}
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

  // ============= RENDER ADD TASK BUTTON =============

  const renderAddTaskButton = (deliverable: Deliverable, size: "sm" | "xs" = "sm") => {
    const isOpen = addTaskDeliverableId === deliverable.id;
    const available = getAvailableAgentsForDeliverable(deliverable);
    const filteredAgents = taskSearchTerm.trim()
      ? available.filter(a => a.name.toLowerCase().includes(taskSearchTerm.trim().toLowerCase()))
      : available;

    return (
      <Popover open={isOpen} onOpenChange={(open) => { setAddTaskDeliverableId(open ? deliverable.id : null); if (!open) setTaskSearchTerm(""); }}>
        <PopoverTrigger asChild>
          <Button
            variant="ghost"
            size="sm"
            className={cn(
              "border border-dashed rounded-lg text-muted-foreground hover:text-foreground hover:border-primary/40 transition-colors",
              size === "xs" ? "h-7 text-[10px] px-2 gap-1" : "h-8 text-xs px-3 gap-1.5"
            )}
          >
            <Plus className={size === "xs" ? "w-3 h-3" : "w-3.5 h-3.5"} />
            Add Task
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-72 p-0" align="start">
          <div className="p-3 border-b">
            <div className="flex items-center gap-2">
              <Search className="w-4 h-4 text-muted-foreground shrink-0" />
              <Input
                placeholder="Search agents..."
                value={taskSearchTerm}
                onChange={(e) => setTaskSearchTerm(e.target.value)}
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
                    onClick={() => addTaskMutation.mutate({ deliverableId: deliverable.id, agentId: agent.id })}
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

  // ============= RENDER TASK ITEM (Tree) =============

  const renderTaskItem = (sa: StageAgent, parentColor: string, taskIndex: number) => (
    <SortableStageItem key={sa.id} id={sa.id}>
      <div className="absolute left-[13px] top-[16px] z-[2]">
        <div className="w-3 h-3 rounded-full border-2 border-card" style={{ backgroundColor: parentColor || "#6366f1" }} />
      </div>
      <div className="ml-10">
        <div className="border rounded-xl bg-background overflow-hidden shadow-card hover:shadow-card-hover transition-all duration-200 group">
          <div className="flex items-center gap-3 px-4 py-3">
            <div
              className="w-9 h-9 rounded-lg flex items-center justify-center overflow-hidden shrink-0 shadow-sm"
              style={{ backgroundColor: sa.agent.color || parentColor || "#6366f1" }}
            >
              {sa.agent.icone_url ? (
                <img src={sa.agent.icone_url} alt={sa.agent.name} className="w-full h-full object-cover" />
              ) : (
                <span className="text-white text-sm font-bold">{sa.agent.name.charAt(0)}</span>
              )}
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs font-mono text-muted-foreground">#{taskIndex + 1}</span>
                <h5 className="font-semibold text-sm text-foreground">{sa.agent.name}</h5>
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
              </div>
              {sa.agent.description && <p className="text-xs text-muted-foreground mt-0.5 line-clamp-1">{sa.agent.description}</p>}
            </div>
            <div className="flex gap-0.5 ml-auto shrink-0 opacity-0 group-hover:opacity-100 transition-opacity">
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => handleEditAgent(sa.agent.id)}>
                    <Pencil className="w-3.5 h-3.5" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Edit Task</TooltipContent>
              </Tooltip>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost" size="icon"
                    className="h-8 w-8 text-destructive hover:text-destructive"
                    onClick={() => setDeleteTarget({ type: "task", id: sa.id, name: sa.agent.name })}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Remove Task</TooltipContent>
              </Tooltip>
            </div>
          </div>
        </div>
      </div>
    </SortableStageItem>
  );

  // ============= RENDER DELIVERABLE (Tree) =============

  const renderDeliverableTree = (deliverable: Deliverable, parentColor: string) => {
    const isExpanded = expandedDeliverables.has(deliverable.id);
    const sortedTasks = [...deliverable.tasks].sort((a, b) => a.order_index - b.order_index);

    return (
      <div key={deliverable.id}>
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
                    {sortedTasks.length} task{sortedTasks.length !== 1 ? "s" : ""}
                  </Badge>
                </div>
                {deliverable.description && <p className="text-xs text-muted-foreground mt-0.5 line-clamp-1">{deliverable.description}</p>}
              </div>
            </div>
            <div className="flex gap-1 ml-3 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity" onClick={(e) => e.stopPropagation()}>
              {renderMoveDeliverableButton(deliverable)}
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
            <div className="border-t bg-muted/5 px-4 py-3.5">
              {sortedTasks.length > 0 ? (
                <DndContext sensors={sensors} collisionDetection={closestCenter} modifiers={[restrictToVerticalAxis]} onDragEnd={(e) => handleTaskDragEnd(e, deliverable.tasks)}>
                  <SortableContext items={sortedTasks.map(t => t.id)} strategy={verticalListSortingStrategy}>
                    <div className="relative ml-4">
                      {sortedTasks.length > 1 && (
                        <div className="absolute left-[18px] top-4 bottom-12 border-l-2 border-dashed opacity-40" style={{ borderColor: parentColor || "#6366f1" }} />
                      )}
                      <div className="space-y-2.5">
                        {sortedTasks.map((task, tIdx) => renderTaskItem(task, parentColor, tIdx))}
                      </div>
                    </div>
                  </SortableContext>
                </DndContext>
              ) : (
                <div className="text-sm text-muted-foreground text-center py-6 border-2 border-dashed rounded-xl bg-muted/10">
                  No tasks yet. Add a task to this deliverable.
                </div>
              )}
              <div className="mt-3 ml-4">{renderAddTaskButton(deliverable, "sm")}</div>
            </div>
          )}
        </div>
      </div>
    );
  };

  // Flatten all deliverables for workflow view (must be before early returns)
  const allWorkflowDeliverables = useMemo(() => {
    const result: { deliverable: Deliverable; methodologyName: string; methodologyColor: string; methodologyIndex: number }[] = [];
    filtered.methodologies.forEach((m, mIdx) => {
      m.deliverables.forEach(d => {
        result.push({ deliverable: d, methodologyName: m.name, methodologyColor: m.color || "#6366f1", methodologyIndex: mIdx });
      });
    });
    return result;
  }, [filtered.methodologies]);

  // ============= LOADING =============

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 border-4 border-primary/30 border-t-primary rounded-full animate-spin" />
          <p className="text-sm text-muted-foreground">Loading orchestrator...</p>
        </div>
      </div>
    );
  }

  const totalMethodologies = filtered.methodologies.length;
  const totalDeliverables = filtered.methodologies.reduce((s, m) => s + m.deliverables.length, 0) + filtered.orphanDeliverables.length;
  const totalTasks = filtered.methodologies.reduce((s, m) => s + m.deliverables.reduce((s2, d) => s2 + d.tasks.length, 0), 0)
    + filtered.orphanDeliverables.reduce((s, d) => s + d.tasks.length, 0)
    + filtered.freeTasks.length;

  return (
    <TooltipProvider delayDuration={200}>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row gap-4 justify-between">
          <div className="flex items-center gap-3 flex-wrap">
            <div className="relative max-w-sm flex-1 min-w-[200px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground w-4 h-4" />
              <Input
                placeholder="Search methodologies, deliverables, tasks..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-10"
              />
            </div>
            <div className="flex items-center gap-1 bg-muted/50 rounded-lg p-1">
              <Button variant={viewMode === "tree" ? "default" : "ghost"} size="sm" className="h-8 gap-1.5" onClick={() => setViewMode("tree")}>
                <List className="w-3.5 h-3.5" /> Tree
              </Button>
              <Button variant={viewMode === "workflow" ? "default" : "ghost"} size="sm" className="h-8 gap-1.5" onClick={() => setViewMode("workflow")}>
                <LayoutGrid className="w-3.5 h-3.5" /> Workflow
              </Button>
            </div>
            <Tooltip>
              <TooltipTrigger asChild><Button variant="ghost" size="icon" className="h-8 w-8" onClick={expandAll}><Eye className="w-4 h-4" /></Button></TooltipTrigger>
              <TooltipContent>Expand All</TooltipContent>
            </Tooltip>
            <Tooltip>
              <TooltipTrigger asChild><Button variant="ghost" size="icon" className="h-8 w-8" onClick={collapseAll}><EyeOff className="w-4 h-4" /></Button></TooltipTrigger>
              <TooltipContent>Collapse All</TooltipContent>
            </Tooltip>
          </div>
          <div className="flex items-center gap-3">
            <div className="hidden md:flex items-center gap-2 text-xs text-muted-foreground">
              <Badge variant="outline" className="gap-1"><Package className="w-3 h-3" />{totalMethodologies}</Badge>
              <Badge variant="outline" className="gap-1"><FileBox className="w-3 h-3" />{totalDeliverables}</Badge>
              <Badge variant="outline" className="gap-1"><Bot className="w-3 h-3" />{totalTasks}</Badge>
            </div>
            <Button onClick={() => { setEditingMethodology(null); setIsMethodologyDialogOpen(true); }}>
              <Plus className="w-4 h-4 mr-2" /> New Methodology
            </Button>
          </div>
        </div>

        {/* Empty State */}
        {totalMethodologies === 0 && filtered.orphanDeliverables.length === 0 && filtered.freeTasks.length === 0 && (
          <div className="text-center py-16 border-2 border-dashed rounded-2xl bg-muted/10">
            <Layers className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
            <h3 className="text-lg font-semibold mb-2">No methodologies yet</h3>
            <p className="text-muted-foreground mb-4">Create your first methodology to start organizing deliverables and tasks.</p>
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
              const sortedDeliverables = [...methodology.deliverables].sort((a, b) => a.order_index - b.order_index);

              return (
                <div key={methodology.id} className={cn("rounded-xl border overflow-hidden transition-all duration-200", colors.border)}>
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

                  {isExpanded && (
                    <div className="px-6 py-5 bg-card/50 space-y-3">
                      {sortedDeliverables.length === 0 && (
                        <div className="text-sm text-muted-foreground text-center py-10 border-2 border-dashed rounded-xl bg-muted/10">
                          No deliverables yet. Add a deliverable to start building this methodology.
                        </div>
                      )}
                      <DndContext sensors={sensors} collisionDetection={closestCenter} modifiers={[restrictToVerticalAxis]} onDragEnd={(e) => handleDeliverableDragEnd(e, methodology.deliverables)}>
                        <SortableContext items={sortedDeliverables.map(d => d.id)} strategy={verticalListSortingStrategy}>
                          <div className="space-y-3">
                            {sortedDeliverables.map((deliverable) => (
                              <SortableDeliverableItem key={deliverable.id} id={deliverable.id}>
                                {renderDeliverableTree(deliverable, methodology.color || "#6366f1")}
                              </SortableDeliverableItem>
                            ))}
                          </div>
                        </SortableContext>
                      </DndContext>
                      <div className="mt-3">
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
                  {filtered.orphanDeliverables.map((d) => renderDeliverableTree(d, "#6366f1"))}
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
                  <div className="flex flex-wrap gap-3">
                    {filtered.freeTasks.map((sa) => (
                      <div key={sa.id} className="border rounded-xl p-3 bg-background shadow-sm group flex items-center gap-3 min-w-[240px]">
                        <div
                          className="w-8 h-8 rounded-lg flex items-center justify-center overflow-hidden shrink-0 shadow-sm"
                          style={{ backgroundColor: sa.agent.color || "#6366f1" }}
                        >
                          {sa.agent.icone_url ? (
                            <img src={sa.agent.icone_url} alt="" className="w-full h-full object-cover" />
                          ) : (
                            <span className="text-white text-xs font-bold">{sa.agent.name.charAt(0)}</span>
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium truncate">{sa.agent.name}</p>
                          <p className="text-[10px] text-muted-foreground">{sa.agent.category}</p>
                        </div>
                        {sa.agent.is_plus && (
                          <Badge className="text-[8px] px-1 py-0 bg-amber-500/15 text-amber-600 border-amber-500/30 dark:text-amber-400 shrink-0">
                            <Zap className="w-2 h-2" />
                          </Badge>
                        )}
                        <div className="flex gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                          <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => handleEditAgent(sa.agent.id)}>
                            <Pencil className="w-2.5 h-2.5" />
                          </Button>
                          <Button variant="ghost" size="icon" className="h-6 w-6 text-destructive hover:text-destructive" onClick={() => setDeleteTarget({ type: "task", id: sa.id, name: sa.agent.name })}>
                            <Trash2 className="w-2.5 h-2.5" />
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ============= WORKFLOW VIEW (Horizontal Pipeline) ============= */}
        {viewMode === "workflow" && (
          <div className="space-y-8">
            {filtered.methodologies.map((methodology, mIndex) => {
              const colors = getColorScheme(mIndex);
              const sortedDeliverables = [...methodology.deliverables].sort((a, b) => a.order_index - b.order_index);

              return (
                <div key={methodology.id} className="space-y-3">
                  {/* Methodology title bar */}
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 shadow-sm" style={{ backgroundColor: methodology.color || "#6366f1" }}>
                      <Package className="w-4 h-4 text-white" />
                    </div>
                    <h3 className={cn("font-bold text-lg", colors.text)}>{methodology.name}</h3>
                    {methodology.description && (
                      <span className="text-xs text-muted-foreground hidden sm:inline">— {methodology.description}</span>
                    )}
                    <div className="flex gap-1 ml-auto shrink-0">
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => handleCreateDeliverable(methodology.id)}>
                            <Plus className="w-3.5 h-3.5" />
                          </Button>
                        </TooltipTrigger>
                        <TooltipContent>Add Deliverable</TooltipContent>
                      </Tooltip>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => { setEditingMethodology(methodology); setIsMethodologyDialogOpen(true); }}>
                            <Pencil className="w-3.5 h-3.5" />
                          </Button>
                        </TooltipTrigger>
                        <TooltipContent>Edit Methodology</TooltipContent>
                      </Tooltip>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive hover:text-destructive" onClick={() => setDeleteTarget({ type: "methodology", id: methodology.id, name: methodology.name })}>
                            <Trash2 className="w-3.5 h-3.5" />
                          </Button>
                        </TooltipTrigger>
                        <TooltipContent>Delete Methodology</TooltipContent>
                      </Tooltip>
                    </div>
                  </div>

                  {/* Horizontal pipeline of deliverables */}
                  <div className="overflow-x-auto pb-2">
                    {sortedDeliverables.length === 0 ? (
                      <div className="text-sm text-muted-foreground text-center py-8 border-2 border-dashed rounded-xl bg-muted/10">
                        No deliverables yet.{" "}
                        <Button variant="link" size="sm" className="ml-1 p-0 h-auto" onClick={() => handleCreateDeliverable(methodology.id)}>
                          Add one
                        </Button>
                      </div>
                    ) : (
                      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={(e) => handleDeliverableDragEnd(e, methodology.deliverables)}>
                        <SortableContext items={sortedDeliverables.map(d => d.id)} strategy={horizontalListSortingStrategy}>
                          <div className="flex gap-0 items-stretch min-w-max">
                            {sortedDeliverables.map((deliverable, dIndex) => {
                              const sortedTasks = [...deliverable.tasks].sort((a, b) => a.order_index - b.order_index);
                              const delivColor = deliverable.color || methodology.color || "#6366f1";

                              return (
                                <div key={deliverable.id} className="flex items-stretch">
                                  <SortableDeliverableItem id={deliverable.id} className="w-[280px] shrink-0">
                                    <div
                                      className="rounded-xl border-2 overflow-hidden h-full flex flex-col bg-card shadow-card hover:shadow-card-hover transition-all duration-200"
                                      style={{ borderColor: delivColor + "35" }}
                                    >
                                      {/* Column header */}
                                      <div
                                        className="px-3.5 py-3 flex items-center gap-2.5 group"
                                        style={{ backgroundColor: delivColor + "12" }}
                                      >
                                        <GripHorizontal
                                          className="w-4 h-4 text-muted-foreground cursor-grab active:cursor-grabbing shrink-0 opacity-40 group-hover:opacity-100 transition-opacity"
                                        />
                                        <div
                                          className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0"
                                          style={{ backgroundColor: delivColor }}
                                        >
                                          <FileBox className="w-3.5 h-3.5 text-white" />
                                        </div>
                                        <div className="flex-1 min-w-0">
                                          <h4 className="font-semibold text-sm truncate">{deliverable.name}</h4>
                                          <p className="text-[10px] text-muted-foreground">
                                            {sortedTasks.length} task{sortedTasks.length !== 1 ? "s" : ""}
                                          </p>
                                        </div>
                                        <div className="flex gap-0.5 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity">
                                          <Tooltip>
                                            <TooltipTrigger asChild>
                                              <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => handleEditDeliverable(deliverable)}>
                                                <Pencil className="w-2.5 h-2.5" />
                                              </Button>
                                            </TooltipTrigger>
                                            <TooltipContent>Edit</TooltipContent>
                                          </Tooltip>
                                          <Tooltip>
                                            <TooltipTrigger asChild>
                                              <Button variant="ghost" size="icon" className="h-6 w-6 text-destructive hover:text-destructive" onClick={() => setDeleteTarget({ type: "deliverable", id: deliverable.id, name: deliverable.name })}>
                                                <Trash2 className="w-2.5 h-2.5" />
                                              </Button>
                                            </TooltipTrigger>
                                            <TooltipContent>Delete</TooltipContent>
                                          </Tooltip>
                                        </div>
                                      </div>

                                      {/* Tasks list with DnD */}
                                      <div className="p-2.5 flex-1 space-y-1.5 min-h-[80px]">
                                        <DndContext sensors={sensors} collisionDetection={closestCenter} modifiers={[restrictToVerticalAxis]} onDragEnd={(e) => handleTaskDragEnd(e, deliverable.tasks)}>
                                          <SortableContext items={sortedTasks.map(t => t.id)} strategy={verticalListSortingStrategy}>
                                            {sortedTasks.map((sa, tIdx) => (
                                              <SortableAgentItem key={sa.id} id={sa.id} isPlus={sa.agent.is_plus}>
                                                <div className="flex items-center gap-2 flex-1 min-w-0">
                                                  <div
                                                    className="w-7 h-7 rounded-md flex items-center justify-center overflow-hidden shrink-0 shadow-sm"
                                                    style={{ backgroundColor: sa.agent.color || delivColor }}
                                                  >
                                                    {sa.agent.icone_url ? (
                                                      <img src={sa.agent.icone_url} alt="" className="w-full h-full object-cover" />
                                                    ) : (
                                                      <span className="text-white text-[9px] font-bold">{sa.agent.name.charAt(0)}</span>
                                                    )}
                                                  </div>
                                                  <div className="flex-1 min-w-0">
                                                    <div className="flex items-center gap-1">
                                                      <span className="text-[10px] font-mono text-muted-foreground">#{tIdx + 1}</span>
                                                      <h5 className="font-medium text-xs truncate">{sa.agent.name}</h5>
                                                    </div>
                                                    <p className="text-[10px] text-muted-foreground truncate">{sa.agent.category}</p>
                                                  </div>
                                                  {sa.agent.is_plus && (
                                                    <Badge className="text-[7px] px-1 py-0 bg-amber-500/15 text-amber-600 border-amber-500/30 dark:text-amber-400 shrink-0">
                                                      <Zap className="w-2 h-2" />
                                                    </Badge>
                                                  )}
                                                </div>
                                                <div className="flex gap-0.5 shrink-0 ml-1">
                                                  <Button variant="ghost" size="icon" className="h-5 w-5" onClick={() => handleEditAgent(sa.agent.id)}>
                                                    <Pencil className="w-2 h-2" />
                                                  </Button>
                                                  <Button variant="ghost" size="icon" className="h-5 w-5 text-destructive hover:text-destructive" onClick={() => setDeleteTarget({ type: "task", id: sa.id, name: sa.agent.name })}>
                                                    <Trash2 className="w-2 h-2" />
                                                  </Button>
                                                </div>
                                              </SortableAgentItem>
                                            ))}
                                          </SortableContext>
                                        </DndContext>
                                        {sortedTasks.length === 0 && (
                                          <div className="text-center py-6 text-[10px] text-muted-foreground border border-dashed rounded-lg bg-muted/10">
                                            No tasks yet
                                          </div>
                                        )}
                                      </div>

                                      {/* Add task footer */}
                                      <div className="px-2.5 pb-2.5">
                                        {renderAddTaskButton(deliverable, "xs")}
                                      </div>
                                    </div>
                                  </SortableDeliverableItem>

                                  {/* Connector arrow between deliverables */}
                                  {dIndex < sortedDeliverables.length - 1 && (
                                    <div className="flex items-center px-1 shrink-0">
                                      <div className="w-6 flex items-center justify-center">
                                        <ChevronRight className="w-5 h-5 text-muted-foreground/40" />
                                      </div>
                                    </div>
                                  )}
                                </div>
                              );
                            })}

                            {/* Add deliverable column */}
                            <div className="flex items-stretch ml-2 shrink-0">
                              <Button
                                variant="outline"
                                className="w-[120px] h-auto min-h-[140px] border-dashed rounded-xl text-muted-foreground hover:text-foreground hover:border-primary/40 flex flex-col gap-2 transition-colors"
                                onClick={() => handleCreateDeliverable(methodology.id)}
                              >
                                <Plus className="w-5 h-5" />
                                <span className="text-[11px]">Add Deliverable</span>
                              </Button>
                            </div>
                          </div>
                        </SortableContext>
                      </DndContext>
                    )}
                  </div>

                  {/* Separator between methodologies */}
                  {mIndex < filtered.methodologies.length - 1 && (
                    <div className="border-t border-dashed border-muted-foreground/20 mt-4" />
                  )}
                </div>
              );
            })}

            {/* Orphan deliverables in workflow */}
            {filtered.orphanDeliverables.length > 0 && (
              <div className="space-y-3">
                <div className="flex items-center gap-3">
                  <Unlink className="w-5 h-5 text-muted-foreground" />
                  <h3 className="font-semibold text-base text-muted-foreground">Standalone Deliverables</h3>
                  <Badge variant="secondary" className="text-xs">{filtered.orphanDeliverables.length}</Badge>
                </div>
                <div className="overflow-x-auto pb-2">
                  <div className="flex gap-3 min-w-max">
                    {filtered.orphanDeliverables.map((d) => {
                      const sortedTasks = [...d.tasks].sort((a, b) => a.order_index - b.order_index);
                      return (
                        <div key={d.id} className="w-[260px] shrink-0 rounded-xl border p-3 bg-card shadow-sm">
                          <div className="flex items-center gap-2 mb-2">
                            <FileBox className="w-4 h-4 text-muted-foreground" />
                            <h4 className="font-semibold text-sm truncate flex-1">{d.name}</h4>
                            <div className="flex gap-0.5">
                              {renderMoveDeliverableButton(d)}
                            </div>
                          </div>
                          <div className="space-y-1">
                            {sortedTasks.map((sa) => (
                              <div key={sa.id} className="flex items-center gap-2 px-2 py-1.5 rounded-md bg-muted/30">
                                <div className="w-5 h-5 rounded flex items-center justify-center overflow-hidden shrink-0" style={{ backgroundColor: sa.agent.color || "#6366f1" }}>
                                  {sa.agent.icone_url ? (
                                    <img src={sa.agent.icone_url} alt="" className="w-full h-full object-cover" />
                                  ) : (
                                    <span className="text-white text-[7px] font-bold">{sa.agent.name.charAt(0)}</span>
                                  )}
                                </div>
                                <span className="text-xs truncate">{sa.agent.name}</span>
                              </div>
                            ))}
                            {sortedTasks.length === 0 && <p className="text-[10px] text-muted-foreground text-center py-2">No tasks</p>}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* Free tasks in workflow */}
            {filtered.freeTasks.length > 0 && (
              <div className="space-y-3">
                <div className="flex items-center gap-3">
                  <Bot className="w-5 h-5 text-muted-foreground" />
                  <h3 className="font-semibold text-base text-muted-foreground">Free Tasks</h3>
                  <Badge variant="secondary" className="text-xs">{filtered.freeTasks.length}</Badge>
                </div>
                <div className="flex gap-3 flex-wrap">
                  {filtered.freeTasks.map((sa) => (
                    <div key={sa.id} className="w-56 shrink-0 rounded-xl border p-3 bg-card shadow-sm group">
                      <div className="flex items-center gap-2">
                        <div className="w-6 h-6 rounded-md flex items-center justify-center overflow-hidden shrink-0" style={{ backgroundColor: sa.agent.color || "#6366f1" }}>
                          {sa.agent.icone_url ? (
                            <img src={sa.agent.icone_url} alt="" className="w-full h-full object-cover" />
                          ) : (
                            <span className="text-white text-[8px] font-bold">{sa.agent.name.charAt(0)}</span>
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <h5 className="font-medium text-sm truncate">{sa.agent.name}</h5>
                          <p className="text-[10px] text-muted-foreground">{sa.agent.category}</p>
                        </div>
                        {sa.agent.is_plus && (
                          <Badge className="text-[7px] px-0.5 py-0 bg-amber-500/15 text-amber-600 border-amber-500/30 dark:text-amber-400 shrink-0">
                            <Zap className="w-1.5 h-1.5" />
                          </Badge>
                        )}
                      </div>
                    </div>
                  ))}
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
