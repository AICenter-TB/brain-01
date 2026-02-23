import { useState, useEffect } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Bot, Search } from "lucide-react";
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

interface AddAgentTaskModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelect: (agent: Agent) => void;
}

const AddAgentTaskModal = ({ open, onOpenChange, onSelect }: AddAgentTaskModalProps) => {
  const [agents, setAgents] = useState<Agent[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");

  useEffect(() => {
    if (!open) return;

    const fetchAgents = async () => {
      setLoading(true);
      const { data, error } = await supabase
        .from("agents")
        .select("id, name, description, color, icon, icone_url, category, is_plus")
        .eq("status", "available")
        .order("name", { ascending: true });

      if (error || !data) {
        setAgents([]);
      } else {
        setAgents(data);
      }
      setLoading(false);
    };

    fetchAgents();
  }, [open]);

  const filteredAgents = agents.filter((a) => {
    const search = searchTerm.toLowerCase().trim();
    if (!search) return true;
    return (
      a.name.toLowerCase().includes(search) ||
      a.description?.toLowerCase().includes(search) ||
      a.category.toLowerCase().includes(search)
    );
  });

  // Group by category
  const grouped = filteredAgents.reduce((acc, agent) => {
    const cat = agent.category || "General";
    if (!acc[cat]) acc[cat] = [];
    acc[cat].push(agent);
    return acc;
  }, {} as Record<string, Agent[]>);

  const handleSelect = (agent: Agent) => {
    onSelect(agent);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[80vh] overflow-hidden flex flex-col">
        <DialogHeader>
          <DialogTitle className="text-xl font-semibold">Select Agent (Task)</DialogTitle>
          <DialogDescription>
            Choose an AI agent to add as a task to this deliverable.
          </DialogDescription>
        </DialogHeader>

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

        {/* List */}
        <div className="flex-1 overflow-y-auto space-y-5 mt-2 pr-1">
          {loading ? (
            <div className="space-y-3">
              {[1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-16 rounded-xl" />
              ))}
            </div>
          ) : Object.keys(grouped).length === 0 ? (
            <div className="text-center py-8 text-muted-foreground text-sm">
              No agents found.
            </div>
          ) : (
            Object.entries(grouped).map(([category, catAgents]) => (
              <div key={category}>
                <div className="flex items-center gap-2 mb-2">
                  <Badge variant="outline" className="text-[10px] font-medium capitalize">
                    {category}
                  </Badge>
                  <span className="text-xs text-muted-foreground">({catAgents.length})</span>
                </div>
                <div className="space-y-2">
                  {catAgents.map((agent) => {
                    const color = agent.color || "#6366f1";
                    return (
                      <button
                        key={agent.id}
                        type="button"
                        onClick={() => handleSelect(agent)}
                        className="w-full flex items-start gap-3 p-3 rounded-xl border-2 border-border hover:shadow-md bg-card cursor-pointer transition-all duration-200 text-left"
                        onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.borderColor = color; }}
                        onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.borderColor = ""; }}
                      >
                        {/* Icon */}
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

                        {/* Content */}
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 mb-0.5">
                            <h4 className="font-semibold text-sm text-foreground">{agent.name}</h4>
                            {agent.is_plus && (
                              <Badge className="text-[9px] h-4 bg-amber-500/20 text-amber-700 border-amber-500/30">
                                Plus
                              </Badge>
                            )}
                          </div>
                          {agent.description && (
                            <p className="text-xs text-muted-foreground line-clamp-2">
                              {agent.description}
                            </p>
                          )}
                        </div>

                        {/* Color dot */}
                        <div
                          className="w-2.5 h-2.5 rounded-full shrink-0 mt-1.5"
                          style={{ backgroundColor: color }}
                        />
                      </button>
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
};

export default AddAgentTaskModal;
