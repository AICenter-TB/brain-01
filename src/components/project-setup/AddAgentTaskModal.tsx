import { useState, useEffect, useMemo } from "react";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Bot, Search, Filter, Check, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";

interface Agent {
  id: string;
  name: string;
  description: string | null;
  color: string | null;
  icon: string | null;
  icone_url: string | null;
  category: string;
  is_plus: boolean;
}

interface AgentWithDeliverable extends Agent {
  deliverable_name: string | null;
  methodology_name: string | null;
}

interface AddAgentTaskModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelect: (agent: Agent) => void;
  alreadySelectedIds?: string[];
}

const AddAgentTaskModal = ({ open, onOpenChange, onSelect, alreadySelectedIds = [] }: AddAgentTaskModalProps) => {
  const [agents, setAgents] = useState<AgentWithDeliverable[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [activeFilter, setActiveFilter] = useState("all");
  const [sessionSelected, setSessionSelected] = useState<AgentWithDeliverable[]>([]);

  useEffect(() => {
    if (!open) return;

    const fetchAgents = async () => {
      setLoading(true);

      const { data: agentsData, error } = await supabase
        .from("agents")
        .select("id, name, description, color, icon, icone_url, category, is_plus")
        .eq("status", "available")
        .order("name", { ascending: true });

      const { data: mappings } = await supabase
        .from("stage_agents")
        .select("agent_id, stages!inner(category_id, stage_categories:stage_categories!inner(name, methodology_id, methodologies:methodologies!inner(name)))");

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

      if (error || !agentsData) {
        setAgents([]);
      } else {
        setAgents(agentsData.map(a => ({
          ...a,
          deliverable_name: agentCategoryMap[a.id]?.deliverable_name || null,
          methodology_name: agentCategoryMap[a.id]?.methodology_name || null,
        })));
      }
      setLoading(false);
    };

    fetchAgents();
    setActiveFilter("all");
    setSearchTerm("");
    setSessionSelected([]);
  }, [open]);

  const filterOptions = useMemo(() => {
    const methodologies = new Set<string>();
    agents.forEach(a => { if (a.methodology_name) methodologies.add(a.methodology_name); });
    return Array.from(methodologies).sort();
  }, [agents]);

  const hasUncategorized = agents.some(a => !a.methodology_name);

  const allSelectedIds = useMemo(() => {
    const ids = new Set(alreadySelectedIds);
    sessionSelected.forEach(a => ids.add(a.id));
    return ids;
  }, [alreadySelectedIds, sessionSelected]);

  const filteredAgents = useMemo(() => {
    return agents.filter(a => {
      if (activeFilter !== "all") {
        if (activeFilter === "uncategorized") {
          if (a.methodology_name) return false;
        } else {
          if (a.methodology_name !== activeFilter) return false;
        }
      }
      const s = searchTerm.toLowerCase().trim();
      if (!s) return true;
      return (
        a.name.toLowerCase().includes(s) ||
        a.description?.toLowerCase().includes(s) ||
        a.deliverable_name?.toLowerCase().includes(s) ||
        a.methodology_name?.toLowerCase().includes(s)
      );
    });
  }, [agents, activeFilter, searchTerm]);

  const grouped = useMemo(() => {
    const groups: Record<string, AgentWithDeliverable[]> = {};
    filteredAgents.forEach(a => {
      const key = a.deliverable_name || "Uncategorized";
      if (!groups[key]) groups[key] = [];
      groups[key].push(a);
    });
    return Object.entries(groups).sort(([a], [b]) => {
      if (a === "Uncategorized") return 1;
      if (b === "Uncategorized") return -1;
      return a.localeCompare(b);
    });
  }, [filteredAgents]);

  // Toggle: only marks/unmarks locally. Real commit happens in handleSave.
  const handleToggleAgent = (agent: AgentWithDeliverable) => {
    if (alreadySelectedIds.includes(agent.id)) return;

    const alreadyInSession = sessionSelected.find(a => a.id === agent.id);
    if (alreadyInSession) {
      setSessionSelected(prev => prev.filter(a => a.id !== agent.id));
    } else {
      setSessionSelected(prev => [...prev, agent]);
    }
  };

  const handleRemoveSessionAgent = (agentId: string) => {
    setSessionSelected(prev => prev.filter(a => a.id !== agentId));
  };

  // Save: emit all selected agents at once and close
  const handleSave = () => {
    if (sessionSelected.length === 0) return;
    sessionSelected.forEach(agent => onSelect(agent));
    setSessionSelected([]);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[80vh] overflow-hidden flex flex-col">
        <DialogHeader>
          <DialogTitle className="text-xl font-semibold">Select Agent (Task)</DialogTitle>
          <DialogDescription>
            Choose AI agents to add as tasks. You can select multiple before closing.
          </DialogDescription>
        </DialogHeader>

        {/* Selected in this session */}
        {sessionSelected.length > 0 && (
          <div className="rounded-lg border border-primary/20 bg-primary/5 p-3 space-y-2">
            <p className="text-xs font-medium text-foreground flex items-center gap-1.5">
              <Check className="w-3.5 h-3.5 text-primary" />
              Added in this session ({sessionSelected.length})
            </p>
            <div className="flex flex-wrap gap-1.5">
              {sessionSelected.map(agent => (
                <Badge
                  key={agent.id}
                  variant="secondary"
                  className="text-xs gap-1 pr-1 bg-primary/10 text-primary border-primary/20"
                >
                  <Bot className="w-3 h-3" />
                  {agent.name}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleRemoveSessionAgent(agent.id);
                    }}
                    className="ml-0.5 rounded-full p-0.5 hover:bg-primary/20 transition-colors"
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
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input
            placeholder="Search agents..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-10"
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
            All ({agents.length})
          </button>
          {filterOptions.map(m => {
            const count = agents.filter(a => a.methodology_name === m).length;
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

        {/* List grouped by deliverable */}
        <div className="flex-1 overflow-y-auto space-y-5 mt-2 pr-1" style={{ scrollbarWidth: 'thin' }}>
          {loading ? (
            <div className="space-y-3">
              {[1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-16 rounded-xl" />
              ))}
            </div>
          ) : grouped.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground text-sm">
              No agents found.
            </div>
          ) : (
            grouped.map(([groupName, catAgents]) => (
              <div key={groupName}>
                <div className="flex items-center gap-2 mb-2 sticky top-0 bg-background/95 backdrop-blur-sm py-1 z-10">
                  <Badge variant="outline" className="text-[10px] font-semibold capitalize">
                    {groupName}
                  </Badge>
                  <span className="text-[10px] text-muted-foreground">({catAgents.length})</span>
                </div>
                <div className="space-y-2">
                  {catAgents.map((agent) => {
                    const color = agent.color || "#6366f1";
                    const isSelected = allSelectedIds.has(agent.id);
                    const isPreviouslySelected = alreadySelectedIds.includes(agent.id);
                    return (
                      <button
                        key={agent.id}
                        type="button"
                        onClick={() => handleToggleAgent(agent)}
                        disabled={isPreviouslySelected}
                        className={cn(
                          "w-full flex items-start gap-3 p-3 rounded-xl border-2 cursor-pointer transition-all duration-200 text-left",
                          isPreviouslySelected
                            ? "border-muted bg-muted/30 opacity-60 cursor-not-allowed"
                            : isSelected
                              ? "border-primary bg-primary/5 shadow-md"
                              : "border-border hover:shadow-md bg-card"
                        )}
                        onMouseEnter={(e) => { if (!isSelected && !isPreviouslySelected) (e.currentTarget as HTMLElement).style.borderColor = color; }}
                        onMouseLeave={(e) => { if (!isSelected && !isPreviouslySelected) (e.currentTarget as HTMLElement).style.borderColor = ""; }}
                      >
                        <div
                          className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0 mt-0.5"
                          style={{ backgroundColor: `${color}20` }}
                        >
                          {agent.icone_url ? (
                            <img src={agent.icone_url} alt="" className="w-4 h-4 object-contain" />
                          ) : (
                            <Bot className="w-4 h-4" style={{ color }} />
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 mb-0.5">
                            <h4 className="font-semibold text-sm text-foreground">{agent.name}</h4>
                            {agent.is_plus && (
                              <Badge className="text-[9px] h-4 bg-amber-500/20 text-amber-700 border-amber-500/30">
                                Plus
                              </Badge>
                            )}
                            {isPreviouslySelected && (
                              <Badge variant="secondary" className="text-[9px] h-4">
                                Already added
                              </Badge>
                            )}
                          </div>
                          {agent.description && (
                            <p className="text-xs text-muted-foreground line-clamp-2">{agent.description}</p>
                          )}
                          {agent.methodology_name && (
                            <p className="text-[10px] text-muted-foreground/70 mt-0.5">{agent.methodology_name}</p>
                          )}
                        </div>
                        {isSelected ? (
                          <div className="w-5 h-5 rounded-full bg-primary flex items-center justify-center shrink-0 mt-1">
                            <Check className="w-3 h-3 text-primary-foreground" />
                          </div>
                        ) : (
                          <div
                            className="w-2.5 h-2.5 rounded-full shrink-0 mt-1.5"
                            style={{ backgroundColor: color }}
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between pt-3 border-t border-border">
          <p className="text-xs text-muted-foreground">
            {sessionSelected.length > 0
              ? `${sessionSelected.length} task${sessionSelected.length > 1 ? 's' : ''} selected`
              : 'Click agents to select them'}
          </p>
          <div className="flex items-center gap-2">
            <Button size="sm" variant="ghost" onClick={() => { setSessionSelected([]); onOpenChange(false); }}>
              Cancel
            </Button>
            <Button size="sm" onClick={handleSave} disabled={sessionSelected.length === 0} className="gap-1.5">
              <Check className="w-3.5 h-3.5" />
              Save{sessionSelected.length > 0 ? ` (${sessionSelected.length})` : ''}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default AddAgentTaskModal;
