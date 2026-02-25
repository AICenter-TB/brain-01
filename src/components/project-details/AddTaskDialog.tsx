import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { secureClient } from "@/lib/secureClient";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Loader2, Search, Brain, Check } from "lucide-react";
import { toast } from "sonner";

interface AddTaskDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: string;
  deliverableId: string;
  deliverableName: string;
  existingTaskAgentIds: string[];
  onAdded: () => void;
}

export function AddTaskDialog({
  open, onOpenChange, projectId, deliverableId, deliverableName,
  existingTaskAgentIds, onAdded
}: AddTaskDialogProps) {
  const [search, setSearch] = useState("");
  const [adding, setAdding] = useState<string | null>(null);

  const { data: agents = [], isLoading } = useQuery({
    queryKey: ['agents-catalog'],
    queryFn: async () => {
      const { data, error } = await secureClient
        .from('agents')
        .select('id, name, description, icon, icone_url, color, is_plus, category')
        .eq('status', 'available')
        .order('name')
        .execute();
      if (error) throw error;
      return data || [];
    },
    enabled: open,
    staleTime: 5 * 60 * 1000,
  });

  const filtered = agents.filter((a: any) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return a.name?.toLowerCase().includes(q) || a.description?.toLowerCase().includes(q) || a.category?.toLowerCase().includes(q);
  });

  const handleAdd = async (agent: any) => {
    setAdding(agent.id);
    try {
      // Get current max order for this deliverable
      const { data: existing } = await secureClient
        .from('project_tasks')
        .select('order')
        .eq('deliverable_id', deliverableId)
        .order('order', { ascending: false })
        .limit(1)
        .execute();
      const maxOrder = (existing && existing.length > 0) ? (existing[0] as any).order + 1 : 0;

      const { error } = await secureClient
        .from('project_tasks')
        .insert({
          project_id: projectId,
          deliverable_id: deliverableId,
          name: agent.name,
          description: agent.description || null,
          template_agent_id: agent.id,
          is_plus: agent.is_plus || false,
          color: agent.color || '#6366f1',
          icon: agent.icon || null,
          order: maxOrder,
          status: 'not_started',
        });

      if (error) throw error;
      toast.success(`Task "${agent.name}" added!`);
      onAdded();
      onOpenChange(false);
    } catch (err: any) {
      console.error('Error adding task:', err);
      toast.error(err.message || 'Failed to add task');
    } finally {
      setAdding(null);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg max-h-[80vh] flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            Add Task
            <Badge variant="secondary" className="text-[10px] font-normal">{deliverableName}</Badge>
          </DialogTitle>
        </DialogHeader>

        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search agents / tasks..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>

        <div className="flex-1 overflow-y-auto space-y-1.5 min-h-0 max-h-[50vh] pr-1" style={{ scrollbarWidth: 'thin' }}>
          {isLoading ? (
            <div className="flex items-center justify-center py-10">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : filtered.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-8">No agents found.</p>
          ) : (
            filtered.map((agent: any) => {
              const alreadyAdded = existingTaskAgentIds.includes(agent.id);
              return (
                <div
                  key={agent.id}
                  className={`flex items-center gap-3 p-3 rounded-lg border transition-colors ${
                    alreadyAdded ? 'opacity-50 bg-muted/30' : 'hover:bg-muted/50'
                  }`}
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
                    <p className="text-[10px] text-muted-foreground/70 capitalize">{agent.category}</p>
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
            })
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
