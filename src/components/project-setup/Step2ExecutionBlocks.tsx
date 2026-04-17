import { useState, useEffect, useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { Calendar } from "@/components/ui/calendar";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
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
  useNewProjectSetupStore,
  type ProjectTask,
  type ExecutionBlock,
} from "@/lib/stores/newProjectSetupStore";
import {
  Bot,
  Plus,
  Search,
  Check,
  Sparkles,
  Trash2,
  Copy,
  Pencil,
  Layers,
  X,
  CalendarIcon,
} from "lucide-react";
import { format } from "date-fns";
import { cn } from "@/lib/utils";
import { supabase } from "@/integrations/supabase/client";
import SimilarProjectsSection from "./SimilarProjectsSection";
import ProjectPreviewSidebar from "./ProjectPreviewSidebar";
import CreateTaskModal from "./CreateTaskModal";
import { toast } from "sonner";

interface CatalogAgent {
  id: string;
  name: string;
  description: string | null;
  icon: string | null;
  iconUrl: string | null;
  color: string | null;
  category: string;
  isPlus: boolean;
  agentType: string;
}

const Step2ExecutionBlocks = () => {
  const store = useNewProjectSetupStore();
  const [agents, setAgents] = useState<CatalogAgent[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Catalog modal (per-block)
  const [catalogBlockId, setCatalogBlockId] = useState<string | null>(null);
  const [catalogSearch, setCatalogSearch] = useState("");
  const [catalogCategory, setCatalogCategory] = useState<string>("all");

  // Custom task modal
  const [customTaskBlockId, setCustomTaskBlockId] = useState<string | null>(null);

  // Block deletion confirm
  const [blockToDelete, setBlockToDelete] = useState<string | null>(null);

  // Inline rename
  const [renamingBlockId, setRenamingBlockId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");

  // Load full agent catalog
  useEffect(() => {
    const loadAgents = async () => {
      setIsLoading(true);
      const { data, error } = await supabase
        .from("agents")
        .select(
          "id, name, description, icon, icone_url, color, category, is_plus, agent_type, status"
        )
        .eq("status", "available")
        .order("category", { ascending: true })
        .order("name", { ascending: true });

      if (error) {
        console.error("Error loading agent catalog:", error);
        toast.error("Failed to load tasks catalog.");
        setIsLoading(false);
        return;
      }

      setAgents(
        (data || []).map((a: any) => ({
          id: a.id,
          name: a.name,
          description: a.description,
          icon: a.icon,
          iconUrl: a.icone_url,
          color: a.color,
          category: a.category || "Other",
          isPlus: a.is_plus || false,
          agentType: a.agent_type || "internal",
        }))
      );
      setIsLoading(false);
    };
    loadAgents();
  }, []);

  // Distinct categories
  const categories = useMemo(() => {
    const set = new Set<string>();
    agents.forEach((a) => set.add(a.category));
    return Array.from(set).sort();
  }, [agents]);

  // Filtered catalog
  const filtered = useMemo(() => {
    const q = catalogSearch.toLowerCase().trim();
    return agents.filter((a) => {
      if (catalogCategory !== "all" && a.category !== catalogCategory) return false;
      if (!q) return true;
      return (
        a.name.toLowerCase().includes(q) ||
        (a.description || "").toLowerCase().includes(q) ||
        a.category.toLowerCase().includes(q)
      );
    });
  }, [agents, catalogSearch, catalogCategory]);

  const grouped = useMemo(() => {
    const map: Record<string, CatalogAgent[]> = {};
    filtered.forEach((a) => {
      if (!map[a.category]) map[a.category] = [];
      map[a.category].push(a);
    });
    return map;
  }, [filtered]);

  // ---------- Block actions ----------
  const handleAddBlock = () => {
    store.addBlock();
    toast.success("New execution block added");
  };

  const confirmDeleteBlock = (id: string) => setBlockToDelete(id);

  const handleDeleteBlock = () => {
    if (!blockToDelete) return;
    // Remove tasks from this block
    const tasksToRemove = store.projectTasks.filter((t) => t.blockId === blockToDelete);
    tasksToRemove.forEach((t) => store.removeTask(t.id));
    store.removeBlock(blockToDelete);
    setBlockToDelete(null);
    toast.success("Block removed");
  };

  const handleDuplicateBlock = (id: string) => {
    const block = store.executionBlocks.find((b) => b.id === id);
    if (!block) return;
    const newBlockId = crypto.randomUUID();
    const newBlock: ExecutionBlock = {
      id: newBlockId,
      name: `${block.name} (copy)`,
      order: store.executionBlocks.length,
      deliverableIds: [],
    };
    store.reorderBlocks([...store.executionBlocks, newBlock]);
    // Clone tasks
    store.projectTasks
      .filter((t) => t.blockId === id)
      .forEach((t) => {
        store.addTask({
          ...t,
          id: crypto.randomUUID(),
          blockId: newBlockId,
        });
      });
    toast.success("Block duplicated");
  };

  const startRename = (block: ExecutionBlock) => {
    setRenamingBlockId(block.id);
    setRenameValue(block.name);
  };

  const commitRename = () => {
    if (renamingBlockId && renameValue.trim()) {
      store.updateBlock(renamingBlockId, { name: renameValue.trim() });
    }
    setRenamingBlockId(null);
    setRenameValue("");
  };

  // ---------- Task actions ----------
  const isAgentInBlock = (agentId: string, blockId: string) =>
    store.projectTasks.some((t) => t.templateAgentId === agentId && t.blockId === blockId);

  const handleToggleAgentInBlock = (agent: CatalogAgent, blockId: string) => {
    const existing = store.projectTasks.find(
      (t) => t.templateAgentId === agent.id && t.blockId === blockId
    );
    if (existing) {
      store.removeTask(existing.id);
      return;
    }
    const newTask: ProjectTask = {
      id: crypto.randomUUID(),
      templateAgentId: agent.id,
      deliverableId: blockId, // legacy compat
      blockId,
      name: agent.name,
      description: agent.description || undefined,
      isPlus: agent.isPlus,
      isExternal: agent.agentType === "external",
      order: store.projectTasks.filter((t) => t.blockId === blockId).length,
      assigneeIds: [],
      startDate: null,
      endDate: null,
      color: agent.color || undefined,
      icon: agent.icon || undefined,
      hasAgent: true,
      dataScope: agent.agentType === "external" ? ["external"] : ["internal"],
    };
    store.addTask(newTask);
  };

  const handleCreateCustomTask = (taskData: {
    name: string;
    description: string;
    hasAgent: boolean;
    dataScope: ("internal" | "external")[];
  }) => {
    if (!customTaskBlockId) return;
    store.addTask({
      id: crypto.randomUUID(),
      templateAgentId: "",
      deliverableId: customTaskBlockId,
      blockId: customTaskBlockId,
      name: taskData.name,
      description: taskData.description,
      isPlus: false,
      isExternal: taskData.dataScope.includes("external"),
      order: store.projectTasks.filter((t) => t.blockId === customTaskBlockId).length,
      assigneeIds: [],
      startDate: null,
      endDate: null,
      hasAgent: taskData.hasAgent,
      dataScope: taskData.dataScope,
    });
    toast.success(`Task "${taskData.name}" added to block`);
  };

  const blocks = [...store.executionBlocks].sort((a, b) => a.order - b.order);
  const totalTasks = store.projectTasks.filter((t) => t.blockId).length;
  const activeBlock = blocks.find((b) => b.id === catalogBlockId);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-6">
      {/* Left column */}
      <div className="space-y-6">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div>
            <h2 className="text-xl font-bold text-foreground">Execution Blocks</h2>
            <p className="text-sm text-muted-foreground mt-1">
              Organize the project into execution blocks. Add the tasks each block needs.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <Badge variant="secondary" className="text-sm gap-1.5 py-1.5 px-3">
              <Layers className="w-3.5 h-3.5" />
              {blocks.length} block{blocks.length !== 1 ? "s" : ""}
            </Badge>
            <Badge variant="secondary" className="text-sm gap-1.5 py-1.5 px-3">
              <Check className="w-3.5 h-3.5" />
              {totalTasks} task{totalTasks !== 1 ? "s" : ""}
            </Badge>
            <Button onClick={handleAddBlock} size="sm" className="gap-1.5">
              <Plus className="w-4 h-4" />
              Add Block
            </Button>
          </div>
        </div>

        {/* Empty state */}
        {blocks.length === 0 && (
          <Card className="border-dashed border-2">
            <CardContent className="py-12 flex flex-col items-center text-center gap-4">
              <div className="w-14 h-14 rounded-full bg-primary/10 flex items-center justify-center">
                <Layers className="w-6 h-6 text-primary" />
              </div>
              <div>
                <h3 className="text-base font-semibold text-foreground">
                  No execution blocks yet
                </h3>
                <p className="text-sm text-muted-foreground mt-1 max-w-md">
                  Start by creating an execution block. You can group related tasks per
                  block — and use the AI assistant on Step 1 to generate them automatically.
                </p>
              </div>
              <Button onClick={handleAddBlock} className="gap-1.5">
                <Plus className="w-4 h-4" />
                Create First Block
              </Button>
            </CardContent>
          </Card>
        )}

        {/* Blocks list */}
        {blocks.map((block, idx) => {
          const blockTasks = store.projectTasks
            .filter((t) => t.blockId === block.id)
            .sort((a, b) => a.order - b.order);
          const isRenaming = renamingBlockId === block.id;

          return (
            <Card key={block.id} className="border-border/60">
              <CardHeader className="pb-3">
                <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                  <div className="flex items-center gap-2 min-w-0 flex-1 flex-wrap">
                    <Badge
                      variant="outline"
                      className="text-xs h-6 px-2 shrink-0 font-mono"
                    >
                      #{idx + 1}
                    </Badge>
                    {isRenaming ? (
                      <Input
                        autoFocus
                        value={renameValue}
                        onChange={(e) => setRenameValue(e.target.value)}
                        onBlur={commitRename}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") commitRename();
                          if (e.key === "Escape") {
                            setRenamingBlockId(null);
                            setRenameValue("");
                          }
                        }}
                        className="h-8 text-sm flex-1 min-w-0 max-w-xs"
                      />
                    ) : (
                      <button
                        type="button"
                        onClick={() => startRename(block)}
                        className="group flex items-center gap-1.5 min-w-0 flex-1"
                      >
                        <CardTitle className="text-base text-foreground truncate min-w-0 text-left">
                          {block.name}
                        </CardTitle>
                        <Pencil className="w-3.5 h-3.5 text-muted-foreground opacity-0 group-hover:opacity-100 shrink-0" />
                      </button>
                    )}
                    <Badge variant="secondary" className="text-[10px] h-5 shrink-0">
                      {blockTasks.length} task{blockTasks.length !== 1 ? "s" : ""}
                    </Badge>
                  </div>

                  <div className="flex items-center gap-1.5 flex-wrap shrink-0">
                    <Popover>
                      <PopoverTrigger asChild>
                        <Button
                          size="sm"
                          variant="outline"
                          className={cn(
                            "h-8 gap-1.5 text-xs",
                            block.dueDate && "border-primary/40 text-primary"
                          )}
                        >
                          <CalendarIcon className="w-3.5 h-3.5" />
                          {block.dueDate
                            ? format(new Date(block.dueDate + "T00:00:00"), "MMM d, yy")
                            : "Set date"}
                        </Button>
                      </PopoverTrigger>
                      <PopoverContent className="w-auto p-3 bg-popover" align="end">
                        <div className="space-y-2">
                          <p className="text-xs font-medium text-foreground px-1">Block due date</p>
                          <Calendar
                            mode="single"
                            selected={block.dueDate ? new Date(block.dueDate + "T00:00:00") : undefined}
                            onSelect={(date) => {
                              if (!date) return;
                              const yyyy = date.getFullYear();
                              const mm = String(date.getMonth() + 1).padStart(2, "0");
                              const dd = String(date.getDate()).padStart(2, "0");
                              store.updateBlock(block.id, { dueDate: `${yyyy}-${mm}-${dd}` });
                            }}
                            initialFocus
                            className={cn("p-0 pointer-events-auto")}
                          />
                          {block.dueDate && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              className="h-7 w-full text-xs text-destructive hover:text-destructive"
                              onClick={() => store.updateBlock(block.id, { dueDate: null })}
                            >
                              Clear date
                            </Button>
                          )}
                        </div>
                      </PopoverContent>
                    </Popover>
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-8 gap-1.5 text-xs"
                      onClick={() => {
                        setCatalogBlockId(block.id);
                        setCatalogSearch("");
                        setCatalogCategory("all");
                      }}
                    >
                      <Bot className="w-3.5 h-3.5" />
                      Browse Tasks
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-8 gap-1.5 text-xs"
                      onClick={() => setCustomTaskBlockId(block.id)}
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Custom Task
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-8 w-8"
                      onClick={() => handleDuplicateBlock(block.id)}
                      title="Duplicate block"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-8 w-8 text-destructive hover:text-destructive"
                      onClick={() => confirmDeleteBlock(block.id)}
                      title="Remove block"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                {blockTasks.length === 0 ? (
                  <div className="rounded-lg border-2 border-dashed border-border py-6 text-center text-sm text-muted-foreground">
                    No tasks in this block yet. Click{" "}
                    <span className="font-medium text-foreground">Browse Tasks</span> or{" "}
                    <span className="font-medium text-foreground">Custom Task</span> to add.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {blockTasks.map((task) => {
                      const color = task.color || "hsl(var(--primary))";
                      return (
                        <div
                          key={task.id}
                          className="flex items-start gap-3 p-3 rounded-lg border border-border bg-card hover:border-muted-foreground/30 transition-colors"
                        >
                          <div
                            className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0"
                            style={{ backgroundColor: `${color}20` }}
                          >
                            <Bot className="w-4 h-4" style={{ color }} />
                          </div>
                          <div className="flex-1 min-w-0">
                            <h5 className="text-sm font-semibold text-foreground leading-tight">
                              {task.name}
                            </h5>
                            {task.description && (
                              <p className="text-xs text-muted-foreground mt-1 line-clamp-2">
                                {task.description}
                              </p>
                            )}
                            <div className="flex items-center gap-1.5 mt-2 flex-wrap">
                              {task.isPlus && (
                                <Badge
                                  variant="secondary"
                                  className="text-[10px] h-4 px-1.5 gap-0.5"
                                >
                                  <Sparkles className="w-2.5 h-2.5" />
                                  Plus
                                </Badge>
                              )}
                              {task.hasAgent && (
                                <Badge variant="outline" className="text-[10px] h-4 px-1.5">
                                  AI agent
                                </Badge>
                              )}
                              {task.isExternal && (
                                <Badge variant="outline" className="text-[10px] h-4 px-1.5">
                                  External
                                </Badge>
                              )}
                            </div>
                          </div>
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-7 w-7 text-muted-foreground hover:text-destructive shrink-0"
                            onClick={() => store.removeTask(task.id)}
                            title="Remove task"
                          >
                            <X className="w-3.5 h-3.5" />
                          </Button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>
          );
        })}

        {/* Add another block helper */}
        {blocks.length > 0 && (
          <Button
            variant="outline"
            className="w-full border-dashed h-12 gap-1.5"
            onClick={handleAddBlock}
          >
            <Plus className="w-4 h-4" />
            Add Another Block
          </Button>
        )}

        {/* Similar Projects */}
        <Separator />
        <SimilarProjectsSection />
      </div>

      {/* Right column - Preview */}
      <div className="hidden lg:block">
        <ProjectPreviewSidebar />
      </div>

      {/* Catalog modal (scoped to a block) */}
      <Dialog
        open={catalogBlockId !== null}
        onOpenChange={(open) => !open && setCatalogBlockId(null)}
      >
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-hidden flex flex-col">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Bot className="w-5 h-5 text-primary" />
              Add Tasks to {activeBlock?.name || "Block"}
            </DialogTitle>
            <DialogDescription>
              Click any task to add it to this block. Click again to remove.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 flex-1 overflow-hidden flex flex-col">
            {/* Search */}
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input
                placeholder="Search tasks by name, description, or category..."
                value={catalogSearch}
                onChange={(e) => setCatalogSearch(e.target.value)}
                className="pl-9"
              />
            </div>

            {/* Categories */}
            {categories.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setCatalogCategory("all")}
                  className={cn(
                    "px-2.5 py-1 rounded-md text-xs font-medium border transition-all",
                    catalogCategory === "all"
                      ? "border-primary bg-primary/10 text-primary"
                      : "border-border bg-card text-muted-foreground hover:border-muted-foreground/40"
                  )}
                >
                  All ({agents.length})
                </button>
                {categories.map((cat) => {
                  const count = agents.filter((a) => a.category === cat).length;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCatalogCategory(cat)}
                      className={cn(
                        "px-2.5 py-1 rounded-md text-xs font-medium border transition-all",
                        catalogCategory === cat
                          ? "border-primary bg-primary/10 text-primary"
                          : "border-border bg-card text-muted-foreground hover:border-muted-foreground/40"
                      )}
                    >
                      {cat} ({count})
                    </button>
                  );
                })}
              </div>
            )}

            {/* List */}
            <div className="flex-1 overflow-y-auto pr-2 -mr-2">
              {isLoading ? (
                <div className="space-y-2">
                  {[1, 2, 3].map((i) => (
                    <Skeleton key={i} className="h-16 w-full rounded-lg" />
                  ))}
                </div>
              ) : filtered.length === 0 ? (
                <div className="text-center py-10 text-sm text-muted-foreground">
                  No tasks found.
                </div>
              ) : (
                <div className="space-y-4">
                  {Object.entries(grouped).map(([cat, list]) => (
                    <div key={cat} className="space-y-2">
                      <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                        {cat}
                      </h4>
                      <div className="space-y-1.5">
                        {list.map((agent) => {
                          const selected =
                            catalogBlockId !== null &&
                            isAgentInBlock(agent.id, catalogBlockId);
                          const color = agent.color || "hsl(var(--primary))";
                          return (
                            <button
                              key={agent.id}
                              type="button"
                              onClick={() =>
                                catalogBlockId &&
                                handleToggleAgentInBlock(agent, catalogBlockId)
                              }
                              className={cn(
                                "w-full text-left flex items-start gap-3 p-2.5 rounded-lg border-2 transition-all",
                                selected
                                  ? "border-primary bg-primary/5"
                                  : "border-border bg-card hover:border-muted-foreground/30"
                              )}
                            >
                              <div
                                className="w-8 h-8 rounded-md flex items-center justify-center shrink-0"
                                style={{ backgroundColor: `${color}20` }}
                              >
                                <Bot className="w-4 h-4" style={{ color }} />
                              </div>
                              <div className="flex-1 min-w-0">
                                <h5 className="text-sm font-semibold text-foreground leading-tight">
                                  {agent.name}
                                </h5>
                                {agent.description && (
                                  <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2">
                                    {agent.description}
                                  </p>
                                )}
                              </div>
                              {selected && (
                                <Check className="w-4 h-4 text-primary shrink-0 mt-1" />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Create Custom Task Modal */}
      <CreateTaskModal
        open={customTaskBlockId !== null}
        onClose={() => setCustomTaskBlockId(null)}
        onSave={handleCreateCustomTask}
      />

      {/* Block delete confirm */}
      <AlertDialog
        open={blockToDelete !== null}
        onOpenChange={(open) => !open && setBlockToDelete(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove this execution block?</AlertDialogTitle>
            <AlertDialogDescription>
              All tasks inside this block will be removed too. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteBlock}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Remove Block
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default Step2ExecutionBlocks;
