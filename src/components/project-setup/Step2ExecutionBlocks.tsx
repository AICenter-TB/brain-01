import { useState, useEffect, useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { useNewProjectSetupStore, type ProjectTask } from "@/lib/stores/newProjectSetupStore";
import { Bot, Plus, Search, ChevronDown, ChevronRight, Check, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";
import { supabase } from "@/integrations/supabase/client";
import SimilarProjectsSection from "./SimilarProjectsSection";
import ProjectPreviewSidebar from "./ProjectPreviewSidebar";
import CreateTaskModal from "./CreateTaskModal";
import { toast } from "sonner";

// Single virtual deliverable id used to keep the existing DB schema happy.
// All tasks in the new flat-list flow are attached to this implicit container.
export const FLAT_TASKS_DELIVERABLE_ID = "__flat_tasks__";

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
  const [search, setSearch] = useState("");
  const [activeCategory, setActiveCategory] = useState<string>("all");
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [showCreateTask, setShowCreateTask] = useState(false);

  // Load full agent catalog (independent of methodology/deliverable)
  useEffect(() => {
    const loadAgents = async () => {
      setIsLoading(true);
      const { data, error } = await supabase
        .from("agents")
        .select("id, name, description, icon, icone_url, color, category, is_plus, agent_type, status")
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

  // Distinct categories for filter
  const categories = useMemo(() => {
    const set = new Set<string>();
    agents.forEach((a) => set.add(a.category));
    return Array.from(set).sort();
  }, [agents]);

  // Filtered agents
  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim();
    return agents.filter((a) => {
      if (activeCategory !== "all" && a.category !== activeCategory) return false;
      if (!q) return true;
      return (
        a.name.toLowerCase().includes(q) ||
        (a.description || "").toLowerCase().includes(q) ||
        a.category.toLowerCase().includes(q)
      );
    });
  }, [agents, search, activeCategory]);

  // Group filtered by category
  const grouped = useMemo(() => {
    const map: Record<string, CatalogAgent[]> = {};
    filtered.forEach((a) => {
      if (!map[a.category]) map[a.category] = [];
      map[a.category].push(a);
    });
    return map;
  }, [filtered]);

  const isSelected = (agentId: string) =>
    store.projectTasks.some(
      (t) => t.templateAgentId === agentId && t.deliverableId === FLAT_TASKS_DELIVERABLE_ID
    );

  const handleToggleAgent = (agent: CatalogAgent) => {
    const existing = store.projectTasks.find(
      (t) => t.templateAgentId === agent.id && t.deliverableId === FLAT_TASKS_DELIVERABLE_ID
    );
    if (existing) {
      store.removeTask(existing.id);
      return;
    }
    const newTask: ProjectTask = {
      id: crypto.randomUUID(),
      templateAgentId: agent.id,
      deliverableId: FLAT_TASKS_DELIVERABLE_ID,
      name: agent.name,
      description: agent.description || undefined,
      isPlus: agent.isPlus,
      isExternal: agent.agentType === "external",
      order: store.projectTasks.length,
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

  const toggleExpand = (id: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleCreateCustomTask = (taskData: {
    name: string;
    description: string;
    hasAgent: boolean;
    dataScope: ("internal" | "external")[];
  }) => {
    store.addTask({
      id: crypto.randomUUID(),
      templateAgentId: "",
      deliverableId: FLAT_TASKS_DELIVERABLE_ID,
      name: taskData.name,
      description: taskData.description,
      isPlus: false,
      isExternal: taskData.dataScope.includes("external"),
      order: store.projectTasks.length,
      assigneeIds: [],
      startDate: null,
      endDate: null,
      hasAgent: taskData.hasAgent,
      dataScope: taskData.dataScope,
    });
    toast.success(`Task "${taskData.name}" created!`);
  };

  const selectedCount = store.projectTasks.filter(
    (t) => t.deliverableId === FLAT_TASKS_DELIVERABLE_ID
  ).length;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-6">
      {/* Left column */}
      <div className="space-y-6">
        {/* Header */}
        <div>
          <h2 className="text-xl font-bold text-foreground">Project Tasks</h2>
          <p className="text-sm text-muted-foreground mt-1">
            Pick the tasks that will be executed in this project. Browse the full catalog or create your own.
          </p>
        </div>

        {/* Selected counter + Create custom */}
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <Badge variant="secondary" className="text-sm gap-1.5 py-1.5 px-3">
            <Check className="w-3.5 h-3.5" />
            {selectedCount} task{selectedCount !== 1 ? "s" : ""} selected
          </Badge>
          <Button
            onClick={() => setShowCreateTask(true)}
            size="sm"
            variant="outline"
            className="gap-1.5"
          >
            <Plus className="w-4 h-4" />
            Create Custom Task
          </Button>
        </div>

        {/* Search + filters */}
        <Card className="border-border/60">
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <Bot className="w-4 h-4 text-primary" />
              Tasks Catalog
            </CardTitle>
            <p className="text-xs text-muted-foreground mt-1">
              Click any task to add it to the project. Click again to remove.
            </p>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* Search */}
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input
                placeholder="Search tasks by name, description, or category..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9"
              />
            </div>

            {/* Category filter chips */}
            {categories.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setActiveCategory("all")}
                  className={cn(
                    "px-2.5 py-1 rounded-md text-xs font-medium border transition-all",
                    activeCategory === "all"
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
                      onClick={() => setActiveCategory(cat)}
                      className={cn(
                        "px-2.5 py-1 rounded-md text-xs font-medium border transition-all",
                        activeCategory === cat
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

            {/* Tasks list */}
            {isLoading ? (
              <div className="space-y-2">
                {[1, 2, 3, 4].map((i) => (
                  <Skeleton key={i} className="h-20 w-full rounded-lg" />
                ))}
              </div>
            ) : filtered.length === 0 ? (
              <div className="text-center py-10 text-sm text-muted-foreground">
                No tasks found. Try a different search or category.
              </div>
            ) : (
              <div className="space-y-5">
                {Object.entries(grouped).map(([cat, list]) => (
                  <div key={cat} className="space-y-2">
                    <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider px-1">
                      {cat}
                    </h4>
                    <div className="space-y-2">
                      {list.map((agent) => {
                        const selected = isSelected(agent.id);
                        const isOpen = expanded.has(agent.id);
                        const color = agent.color || "hsl(var(--primary))";
                        return (
                          <div
                            key={agent.id}
                            className={cn(
                              "rounded-lg border-2 transition-all overflow-hidden",
                              selected
                                ? "border-primary bg-primary/5"
                                : "border-border bg-card hover:border-muted-foreground/30"
                            )}
                          >
                            <div className="flex items-start gap-3 p-3">
                              {/* Icon */}
                              <div
                                className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0"
                                style={{ backgroundColor: `${color}20` }}
                              >
                                {agent.iconUrl ? (
                                  <img
                                    src={agent.iconUrl}
                                    alt=""
                                    className="w-5 h-5 object-contain"
                                  />
                                ) : (
                                  <Bot className="w-4 h-4" style={{ color }} />
                                )}
                              </div>

                              {/* Body */}
                              <div className="flex-1 min-w-0">
                                <div className="flex items-start justify-between gap-2">
                                  <div className="min-w-0">
                                    <h5 className="text-sm font-semibold text-foreground leading-tight">
                                      {agent.name}
                                    </h5>
                                    {agent.description && (
                                      <p
                                        className={cn(
                                          "text-xs text-muted-foreground mt-1 leading-snug",
                                          !isOpen && "line-clamp-2"
                                        )}
                                      >
                                        {agent.description}
                                      </p>
                                    )}
                                    {agent.description && agent.description.length > 100 && (
                                      <button
                                        type="button"
                                        onClick={() => toggleExpand(agent.id)}
                                        className="text-[11px] text-primary hover:underline mt-1 inline-flex items-center gap-1"
                                      >
                                        {isOpen ? (
                                          <>
                                            <ChevronDown className="w-3 h-3" />
                                            Show less
                                          </>
                                        ) : (
                                          <>
                                            <ChevronRight className="w-3 h-3" />
                                            Show more
                                          </>
                                        )}
                                      </button>
                                    )}
                                  </div>

                                  {/* Add/Remove button */}
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant={selected ? "default" : "outline"}
                                    className={cn(
                                      "h-8 shrink-0 gap-1.5 text-xs",
                                      selected && "bg-primary text-primary-foreground"
                                    )}
                                    onClick={() => handleToggleAgent(agent)}
                                  >
                                    {selected ? (
                                      <>
                                        <Check className="w-3.5 h-3.5" />
                                        Added
                                      </>
                                    ) : (
                                      <>
                                        <Plus className="w-3.5 h-3.5" />
                                        Add
                                      </>
                                    )}
                                  </Button>
                                </div>

                                {/* Meta badges */}
                                <div className="flex items-center gap-1.5 mt-2 flex-wrap">
                                  {agent.isPlus && (
                                    <Badge
                                      variant="secondary"
                                      className="text-[10px] h-4 px-1.5 gap-0.5"
                                    >
                                      <Sparkles className="w-2.5 h-2.5" />
                                      Plus
                                    </Badge>
                                  )}
                                  <Badge
                                    variant="outline"
                                    className="text-[10px] h-4 px-1.5"
                                  >
                                    {agent.agentType === "external" ? "External" : "Internal"}
                                  </Badge>
                                </div>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Custom tasks created by user */}
        {store.projectTasks.some(
          (t) => t.deliverableId === FLAT_TASKS_DELIVERABLE_ID && !t.templateAgentId
        ) && (
          <Card className="border-border/60">
            <CardHeader className="pb-3">
              <CardTitle className="text-base flex items-center gap-2">
                <Plus className="w-4 h-4 text-primary" />
                Custom Tasks
              </CardTitle>
              <p className="text-xs text-muted-foreground mt-1">
                Tasks you created manually for this project.
              </p>
            </CardHeader>
            <CardContent>
              <div className="space-y-2">
                {store.projectTasks
                  .filter(
                    (t) =>
                      t.deliverableId === FLAT_TASKS_DELIVERABLE_ID && !t.templateAgentId
                  )
                  .map((t) => (
                    <div
                      key={t.id}
                      className="flex items-start justify-between gap-3 p-3 rounded-lg border-2 border-primary bg-primary/5"
                    >
                      <div className="flex-1 min-w-0">
                        <h5 className="text-sm font-semibold text-foreground">
                          {t.name}
                        </h5>
                        {t.description && (
                          <p className="text-xs text-muted-foreground mt-1 line-clamp-2">
                            {t.description}
                          </p>
                        )}
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-8 shrink-0 text-xs"
                        onClick={() => store.removeTask(t.id)}
                      >
                        Remove
                      </Button>
                    </div>
                  ))}
              </div>
            </CardContent>
          </Card>
        )}

        {/* Similar Projects */}
        <Separator />
        <SimilarProjectsSection />
      </div>

      {/* Right column - Preview */}
      <div className="hidden lg:block">
        <ProjectPreviewSidebar />
      </div>

      {/* Create Custom Task Modal */}
      <CreateTaskModal
        open={showCreateTask}
        onClose={() => setShowCreateTask(false)}
        onSave={handleCreateCustomTask}
      />
    </div>
  );
};

export default Step2ExecutionBlocks;
