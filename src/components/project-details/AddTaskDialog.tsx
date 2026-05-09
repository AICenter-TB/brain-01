import { useState, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { secureClient, entityApi } from "@/lib/secureClient";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Loader2, Search, Brain, Check, Filter, X, Plus, Sparkles } from "lucide-react";
import { Textarea } from "@/components/ui/textarea";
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
  const [activeFilter, setActiveFilter] = useState<string>("all");
  const [selected, setSelected] = useState<AgentWithCategory[]>([]);
  const [saving, setSaving] = useState(false);
  const [customMode, setCustomMode] = useState(false);
  const [customName, setCustomName] = useState("");
  const [customDescription, setCustomDescription] = useState("");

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
      if (activeFilter !== "all") {
        if (activeFilter === "uncategorized") {
          if (a.methodology_name) return false;
        } else {
          if (a.methodology_name !== activeFilter) return false;
        }
      }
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
    const sorted = Object.entries(groups).sort(([a], [b]) => {
      if (a === "Uncategorized") return 1;
      if (b === "Uncategorized") return -1;
      return a.localeCompare(b);
    });
    return sorted;
  }, [filtered]);

  const selectedIds = useMemo(() => new Set(selected.map(s => s.id)), [selected]);

  const toggleAgent = (agent: AgentWithCategory) => {
    if (existingTaskAgentIds.includes(agent.id)) return;
    setSelected(prev =>
      prev.some(p => p.id === agent.id)
        ? prev.filter(p => p.id !== agent.id)
        : [...prev, agent]
    );
  };

  const handleClose = () => {
    setSelected([]);
    setSearch("");
    setActiveFilter("all");
    setCustomMode(false);
    setCustomName("");
    setCustomDescription("");
    onOpenChange(false);
  };

  const handleSaveCustom = async () => {
    if (!customName.trim() || saving) return;
    setSaving(true);
    try {
      const { data: existing } = await secureClient
        .from('project_tasks')
        .select('order')
        .eq('deliverable_id', deliverableId)
        .order('order', { ascending: false })
        .limit(1)
        .execute();
      const startOrder = (existing && existing.length > 0) ? (existing[0] as any).order + 1 : 0;

      const payload = {
        project_id: projectId,
        deliverable_id: deliverableId,
        name: customName.trim(),
        description: customDescription.trim() || null,
        template_agent_id: null,
        is_plus: false,
        color: '#6366f1',
        icon: null,
        order: startOrder,
        status: 'not_started' as const,
      };

      const { data, error } = await secureClient.from('project_tasks').insert(payload);
      if (error) throw error;
      const inserted = Array.isArray(data) ? data[0] : data;
      const insertedRow = inserted || { ...payload, id: crypto.randomUUID(), created_at: new Date().toISOString() };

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
                project_tasks: [...(d.project_tasks || []), { ...insertedRow, assignee_ids: [] }]
              };
            })
          };
        }
      );

      toast.success(`Custom task "${customName.trim()}" added`);

      entityApi.projects.manageTaskFolder({
        project_id: projectId,
        task_id: (insertedRow as any).id,
        deliverable_id: deliverableId,
        action: 'create',
        deliverable_name: deliverableName,
        task_name: (insertedRow as any).name,
      }).catch(err => console.error('SharePoint folder creation failed (non-blocking):', err));
      entityApi.projects.regenerateProjectSheet(projectId)
        .catch(err => console.error('Project sheet regen failed (non-blocking):', err));

      queryClient.invalidateQueries({ queryKey: ['project-details', projectId] });
      onAdded();
      handleClose();
    } catch (err: any) {
      console.error('Error adding custom task:', err);
      toast.error(err.message || 'Failed to add custom task');
    } finally {
      setSaving(false);
    }
  };

  const handleSave = async () => {
    if (selected.length === 0 || saving) return;
    setSaving(true);
    try {
      // Get current max order for this block
      const { data: existing } = await secureClient
        .from('project_tasks')
        .select('order')
        .eq('deliverable_id', deliverableId)
        .order('order', { ascending: false })
        .limit(1)
        .execute();
      const startOrder = (existing && existing.length > 0) ? (existing[0] as any).order + 1 : 0;

      // Build payloads
      const payloads = selected.map((agent, idx) => ({
        project_id: projectId,
        deliverable_id: deliverableId,
        name: agent.name,
        description: agent.description || null,
        template_agent_id: agent.id,
        is_plus: agent.is_plus || false,
        color: agent.color || '#6366f1',
        icon: agent.icon || null,
        order: startOrder + idx,
        status: 'not_started' as const,
      }));

      // Insert one-by-one to keep response shape consistent across secureClient
      const inserted: any[] = [];
      for (const p of payloads) {
        const { data, error } = await secureClient
          .from('project_tasks')
          .insert(p);
        if (error) throw error;
        const row = Array.isArray(data) ? data[0] : data;
        inserted.push(row || { ...p, id: crypto.randomUUID(), created_at: new Date().toISOString() });
      }

      // Optimistic cache update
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
                  ...inserted.map(i => ({ ...i, assignee_ids: [] }))
                ]
              };
            })
          };
        }
      );

      toast.success(
        selected.length === 1
          ? `Task "${selected[0].name}" added`
          : `${selected.length} tasks added to ${deliverableName}`
      );

      // Background SharePoint folders + sheet regen
      for (const i of inserted) {
        entityApi.projects.manageTaskFolder({
          project_id: projectId,
          task_id: i.id,
          deliverable_id: deliverableId,
          action: 'create',
          deliverable_name: deliverableName,
          task_name: i.name,
        }).catch(err => console.error('SharePoint folder creation failed (non-blocking):', err));
      }
      entityApi.projects.regenerateProjectSheet(projectId)
        .catch(err => console.error('Project sheet regen failed (non-blocking):', err));

      queryClient.invalidateQueries({ queryKey: ['project-details', projectId] });
      onAdded();
      handleClose();
    } catch (err: any) {
      console.error('Error adding tasks:', err);
      toast.error(err.message || 'Failed to add tasks');
    } finally {
      setSaving(false);
    }
  };

  const hasUncategorized = agentsData.some(a => !a.methodology_name);

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) handleClose(); else onOpenChange(o); }}>
      <DialogContent className="sm:max-w-lg max-h-[85vh] flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            {customMode ? "Create Custom Task" : "Add Tasks"}
            <Badge variant="secondary" className="text-[10px] font-normal">{deliverableName}</Badge>
          </DialogTitle>
        </DialogHeader>

        {/* Mode toggle */}
        <div className="flex items-center gap-1.5 p-1 rounded-lg bg-muted/40 border border-border">
          <button
            type="button"
            onClick={() => setCustomMode(false)}
            className={cn(
              "flex-1 flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors",
              !customMode ? "bg-background shadow-sm text-foreground" : "text-muted-foreground hover:text-foreground"
            )}
          >
            <Sparkles className="w-3.5 h-3.5" />
            From Catalog
          </button>
          <button
            type="button"
            onClick={() => setCustomMode(true)}
            className={cn(
              "flex-1 flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors",
              customMode ? "bg-background shadow-sm text-foreground" : "text-muted-foreground hover:text-foreground"
            )}
          >
            <Plus className="w-3.5 h-3.5" />
            Custom Task
          </button>
        </div>

        {customMode ? (
          <div className="flex-1 flex flex-col gap-3 min-h-0">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-foreground">Task Name *</label>
              <Input
                placeholder="e.g. Review competitor pricing"
                value={customName}
                onChange={e => setCustomName(e.target.value)}
                autoFocus
              />
            </div>
            <div className="space-y-1.5 flex-1 flex flex-col">
              <label className="text-xs font-medium text-foreground">Description (optional)</label>
              <Textarea
                placeholder="Describe what needs to be done..."
                value={customDescription}
                onChange={e => setCustomDescription(e.target.value)}
                className="flex-1 min-h-[120px] resize-none"
              />
            </div>
            <div className="flex items-center justify-end gap-2 pt-3 border-t border-border">
              <Button size="sm" variant="ghost" onClick={handleClose} disabled={saving}>Cancel</Button>
              <Button size="sm" onClick={handleSaveCustom} disabled={!customName.trim() || saving} className="gap-1.5">
                {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                Create Task
              </Button>
            </div>
          </div>
        ) : (<>

        {/* Selected chips */}
        {selected.length > 0 && (
          <div className="rounded-lg border border-primary/20 bg-primary/5 p-2.5 space-y-1.5">
            <p className="text-[11px] font-medium text-foreground flex items-center gap-1.5">
              <Check className="w-3 h-3 text-primary" />
              Selected ({selected.length})
            </p>
            <div className="flex flex-wrap gap-1.5">
              {selected.map(agent => (
                <Badge
                  key={agent.id}
                  variant="secondary"
                  className="text-[11px] gap-1 pr-1 bg-primary/10 text-primary border-primary/20"
                >
                  {agent.name}
                  <button
                    type="button"
                    onClick={() => setSelected(prev => prev.filter(p => p.id !== agent.id))}
                    className="ml-0.5 rounded-full p-0.5 hover:bg-primary/20"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </Badge>
              ))}
            </div>
          </div>
        )}

        {/* Search */}
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search tasks..."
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

        {/* Agent list */}
        <div className="flex-1 overflow-y-auto space-y-4 min-h-0 max-h-[45vh] pr-1" style={{ scrollbarWidth: 'thin' }}>
          {isLoading ? (
            <div className="flex items-center justify-center py-10">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : grouped.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-8">No tasks found.</p>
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
                    const isSelected = selectedIds.has(agent.id);
                    return (
                      <button
                        key={agent.id}
                        type="button"
                        onClick={() => toggleAgent(agent)}
                        disabled={alreadyAdded}
                        className={cn(
                          "w-full flex items-center gap-3 p-3 rounded-lg border-2 transition-all text-left",
                          alreadyAdded
                            ? "opacity-50 bg-muted/30 cursor-not-allowed border-border"
                            : isSelected
                              ? "border-primary bg-primary/5 shadow-sm"
                              : "border-border hover:bg-muted/50 hover:border-muted-foreground/30"
                        )}
                      >
                        <div
                          className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0"
                          style={{ backgroundColor: `${agent.color || 'hsl(var(--primary))'}20` }}
                        >
                          {agent.icone_url ? (
                            <img src={agent.icone_url} alt="" className="w-5 h-5" />
                          ) : (
                            <Brain className="w-4 h-4" style={{ color: agent.color || 'hsl(var(--primary))' }} />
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
                        ) : isSelected ? (
                          <div className="w-5 h-5 rounded-full bg-primary flex items-center justify-center shrink-0">
                            <Check className="w-3 h-3 text-primary-foreground" />
                          </div>
                        ) : (
                          <div className="w-5 h-5 rounded-full border-2 border-border shrink-0" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </div>

        {/* Footer with Save */}
        <div className="flex items-center justify-between pt-3 border-t border-border">
          <p className="text-xs text-muted-foreground">
            {selected.length > 0
              ? `${selected.length} task${selected.length > 1 ? 's' : ''} selected`
              : 'Select tasks to add'}
          </p>
          <div className="flex items-center gap-2">
            <Button size="sm" variant="ghost" onClick={handleClose} disabled={saving}>
              Cancel
            </Button>
            <Button size="sm" onClick={handleSave} disabled={selected.length === 0 || saving} className="gap-1.5">
              {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
              Save{selected.length > 0 ? ` (${selected.length})` : ''}
            </Button>
          </div>
        </div>
        </>)}
      </DialogContent>
    </Dialog>
  );
}
