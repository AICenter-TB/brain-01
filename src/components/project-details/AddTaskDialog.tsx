import { useState, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { secureClient, entityApi } from "@/lib/secureClient";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Loader2, Search, Brain, Check, Filter } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

interface AddTaskDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: string;
  deliverableId: string;
  deliverableName: string;
  existingTaskAgentIds: string[];
  onAdded: () => void;
}

interface AgentWithCategory {
  id: string;
  name: string;
  description: string | null;
  icon: string | null;
  icone_url: string | null;
  color: string | null;
  is_plus: boolean;
  category: string;
  deliverable_name: string | null;
  methodology_name: string | null;
}

export function AddTaskDialog({
  open, onOpenChange, projectId, deliverableId, deliverableName,
  existingTaskAgentIds, onAdded
}: AddTaskDialogProps) {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [adding, setAdding] = useState<string | null>(null);
  const [activeFilter, setActiveFilter] = useState<string>("all");

  // Fetch agents with their deliverable (stage_category) info
  const { data: agentsData = [], isLoading } = useQuery({
    queryKey: ['agents-catalog-with-categories'],
    queryFn: async () => {
      // Fetch agents
      const { data: agents, error: agentsErr } = await secureClient
        .from('agents')
        .select('id, name, description, icon, icone_url, color, is_plus, category')
        .eq('status', 'available')
        .order('name')
        .execute();
      if (agentsErr) throw agentsErr;

      // Fetch stage_agents → stages → stage_categories → methodologies mapping
      const { data: mappings } = await secureClient
        .from('stage_agents')
        .select('agent_id, stages!inner(category_id, stage_categories:stage_categories!inner(name, methodology_id, methodologies:methodologies!inner(name)))')
        .execute();

      // Build agent→category map
      const agentCategoryMap: Record<string, { deliverable_name: string; methodology_name: string }> = {};
      if (mappings) {
        for (const m of mappings as any[]) {
          const sc = m.stages?.stage_categories;
          const meth = sc?.methodologies;
          if (sc && meth) {
            agentCategoryMap[m.agent_id] = {
              deliverable_name: sc.name,
              methodology_name: meth.name,
            };
          }
        }
      }

      return (agents || []).map((a: any) => ({
        ...a,
        deliverable_name: agentCategoryMap[a.id]?.deliverable_name || null,
        methodology_name: agentCategoryMap[a.id]?.methodology_name || null,
      })) as AgentWithCategory[];
    },
    enabled: open,
    staleTime: 5 * 60 * 1000,
  });

  // Build filter options from methodologies
  const filterOptions = useMemo(() => {
    const methodologies = new Set<string>();
    agentsData.forEach(a => {
      if (a.methodology_name) methodologies.add(a.methodology_name);
    });
    return Array.from(methodologies).sort();
  }, [agentsData]);

  // Filter and search
  const filtered = useMemo(() => {
    return agentsData.filter(a => {
      // Apply methodology filter
      if (activeFilter !== "all") {
        if (activeFilter === "uncategorized") {
          if (a.methodology_name) return false;
        } else {
          if (a.methodology_name !== activeFilter) return false;
        }
      }
      // Apply search
      if (search.trim()) {
        const q = search.toLowerCase();
        return a.name?.toLowerCase().includes(q) || 
               a.description?.toLowerCase().includes(q) || 
               a.deliverable_name?.toLowerCase().includes(q) ||
               a.methodology_name?.toLowerCase().includes(q);
      }
      return true;
    });
  }, [agentsData, activeFilter, search]);

  // Group by deliverable
  const grouped = useMemo(() => {
    const groups: Record<string, AgentWithCategory[]> = {};
    filtered.forEach(a => {
      const key = a.deliverable_name || "Uncategorized";
      if (!groups[key]) groups[key] = [];
      groups[key].push(a);
    });
    // Sort groups: categorized first, then uncategorized
    const sorted = Object.entries(groups).sort(([a], [b]) => {
      if (a === "Uncategorized") return 1;
      if (b === "Uncategorized") return -1;
      return a.localeCompare(b);
    });
    return sorted;
  }, [filtered]);

  const handleAdd = async (agent: AgentWithCategory) => {
    setAdding(agent.id);
    try {
      const { data: existing } = await secureClient
        .from('project_tasks')
        .select('order')
        .eq('deliverable_id', deliverableId)
        .order('order', { ascending: false })
        .limit(1)
        .execute();
      const maxOrder = (existing && existing.length > 0) ? (existing[0] as any).order + 1 : 0;

      const newTask = {
        project_id: projectId,
        deliverable_id: deliverableId,
        name: agent.name,
        description: agent.description || null,
        template_agent_id: agent.id,
        is_plus: agent.is_plus || false,
        color: agent.color || '#6366f1',
        icon: agent.icon || null,
        order: maxOrder,
        status: 'not_started' as const,
      };

      const { data: insertedData, error } = await secureClient
        .from('project_tasks')
        .insert(newTask);

      if (error) throw error;

      // Optimistic update: inject the new task directly into the cache
      const insertedTask = (Array.isArray(insertedData) ? insertedData[0] : insertedData) || { ...newTask, id: crypto.randomUUID(), created_at: new Date().toISOString() };
      
      // Use partial key match since queryKey includes userId
      queryClient.setQueriesData(
        { queryKey: ['project-details', projectId] },
        (old: any) => {
          if (!old?.deliverables) return old;
          return {
            ...old,
            deliverables: old.deliverables.map((d: any) => {
              if (d.id !== deliverableId) return d;
              return {
                ...d,
                project_tasks: [
                  ...(d.project_tasks || []),
                  { ...insertedTask, assignee_ids: [] }
                ]
              };
            })
          };
        }
      );

      toast.success(`Task "${agent.name}" added!`);
      // Background: create SharePoint folder for the task
      entityApi.projects.manageTaskFolder({
        project_id: projectId,
        task_id: insertedTask.id,
        deliverable_id: deliverableId,
        action: 'create',
        deliverable_name: deliverableName,
        task_name: agent.name,
      }).catch(err => console.error('SharePoint folder creation failed (non-blocking):', err));
      // Background: regenerate project sheet
      entityApi.projects.regenerateProjectSheet(projectId)
        .catch(err => console.error('Project sheet regen failed (non-blocking):', err));
      // Background refetch to sync with server (non-blocking)
      queryClient.invalidateQueries({ queryKey: ['project-details', projectId] });
      onOpenChange(false);
    } catch (err: any) {
      console.error('Error adding task:', err);
      toast.error(err.message || 'Failed to add task');
    } finally {
      setAdding(null);
    }
  };

  const hasUncategorized = agentsData.some(a => !a.methodology_name);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg max-h-[80vh] flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            Add Task
            <Badge variant="secondary" className="text-[10px] font-normal">{deliverableName}</Badge>
          </DialogTitle>
        </DialogHeader>

        {/* Search */}
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search agents / tasks..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>

        {/* Filter tabs */}
        <div className="flex items-center gap-1.5 flex-wrap">
          <Filter className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
          <button
            onClick={() => setActiveFilter("all")}
            className={cn(
              "px-2.5 py-1 rounded-full text-[11px] font-medium transition-colors border",
              activeFilter === "all"
                ? "bg-primary text-primary-foreground border-primary"
                : "bg-muted/50 text-muted-foreground border-border hover:bg-muted"
            )}
          >
            All ({agentsData.length})
          </button>
          {filterOptions.map(m => {
            const count = agentsData.filter(a => a.methodology_name === m).length;
            return (
              <button
                key={m}
                onClick={() => setActiveFilter(m)}
                className={cn(
                  "px-2.5 py-1 rounded-full text-[11px] font-medium transition-colors border",
                  activeFilter === m
                    ? "bg-primary text-primary-foreground border-primary"
                    : "bg-muted/50 text-muted-foreground border-border hover:bg-muted"
                )}
              >
                {m} ({count})
              </button>
            );
          })}
          {hasUncategorized && (
            <button
              onClick={() => setActiveFilter("uncategorized")}
              className={cn(
                "px-2.5 py-1 rounded-full text-[11px] font-medium transition-colors border",
                activeFilter === "uncategorized"
                  ? "bg-primary text-primary-foreground border-primary"
                  : "bg-muted/50 text-muted-foreground border-border hover:bg-muted"
              )}
            >
              Other
            </button>
          )}
        </div>

        {/* Agent list grouped by deliverable */}
        <div className="flex-1 overflow-y-auto space-y-4 min-h-0 max-h-[50vh] pr-1" style={{ scrollbarWidth: 'thin' }}>
          {isLoading ? (
            <div className="flex items-center justify-center py-10">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : grouped.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-8">No agents found.</p>
          ) : (
            grouped.map(([groupName, agents]) => (
              <div key={groupName}>
                <div className="flex items-center gap-2 mb-2 sticky top-0 bg-background/95 backdrop-blur-sm py-1 z-10">
                  <Badge variant="outline" className="text-[10px] font-semibold capitalize">
                    {groupName}
                  </Badge>
                  <span className="text-[10px] text-muted-foreground">({agents.length})</span>
                </div>
                <div className="space-y-1.5">
                  {agents.map((agent) => {
                    const alreadyAdded = existingTaskAgentIds.includes(agent.id);
                    return (
                      <div
                        key={agent.id}
                        className={cn(
                          "flex items-center gap-3 p-3 rounded-lg border transition-colors",
                          alreadyAdded ? "opacity-50 bg-muted/30" : "hover:bg-muted/50"
                        )}
                      >
                        <div
                          className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0"
                          style={{ backgroundColor: `${agent.color || '#6366f1'}20` }}
                        >
                          {agent.icone_url ? (
                            <img src={agent.icone_url} alt="" className="w-5 h-5" />
                          ) : (
                            <Brain className="w-4 h-4" style={{ color: agent.color || '#6366f1' }} />
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-1.5">
                            <p className="text-sm font-medium truncate">{agent.name}</p>
                            {agent.is_plus && (
                              <Badge variant="secondary" className="text-[8px] h-3.5 px-1">Plus</Badge>
                            )}
                          </div>
                          {agent.description && (
                            <p className="text-xs text-muted-foreground line-clamp-1">{agent.description}</p>
                          )}
                          {agent.methodology_name && (
                            <p className="text-[10px] text-muted-foreground/70">{agent.methodology_name}</p>
                          )}
                        </div>
                        {alreadyAdded ? (
                          <Check className="h-4 w-4 text-green-500 shrink-0" />
                        ) : (
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 text-xs shrink-0"
                            disabled={!!adding}
                            onClick={() => handleAdd(agent)}
                          >
                            {adding === agent.id ? <Loader2 className="h-3 w-3 animate-spin" /> : 'Add'}
                          </Button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}