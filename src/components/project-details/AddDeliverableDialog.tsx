import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { secureClient } from "@/lib/secureClient";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Loader2, Search, Layers, Check } from "lucide-react";
import { toast } from "sonner";

interface AddDeliverableDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: string;
  existingDeliverableIds: string[];
  onAdded: () => void;
}

export function AddDeliverableDialog({
  open, onOpenChange, projectId, existingDeliverableIds, onAdded
}: AddDeliverableDialogProps) {
  const [search, setSearch] = useState("");
  const [adding, setAdding] = useState<string | null>(null);

  const { data: catalog = [], isLoading } = useQuery({
    queryKey: ['stage-categories-catalog'],
    queryFn: async () => {
      const { data, error } = await secureClient
        .from('stage_categories')
        .select('id, name, description, icon, icon_url, color')
        .order('name')
        .execute();
      if (error) throw error;
      return data || [];
    },
    enabled: open,
    staleTime: 5 * 60 * 1000,
  });

  const filtered = catalog.filter((c: any) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return c.name?.toLowerCase().includes(q) || c.description?.toLowerCase().includes(q);
  });

  const handleAdd = async (item: any) => {
    setAdding(item.id);
    try {
      // Get current max order
      const { data: existing } = await secureClient
        .from('project_deliverables')
        .select('order')
        .eq('project_id', projectId)
        .order('order', { ascending: false })
        .limit(1)
        .execute();
      const maxOrder = (existing && existing.length > 0) ? (existing[0] as any).order + 1 : 0;

      const { error } = await secureClient
        .from('project_deliverables')
        .insert({
          project_id: projectId,
          name: item.name,
          description: item.description || null,
          color: item.color || '#6366f1',
          icon: item.icon || null,
          icon_url: item.icon_url || null,
          template_category_id: item.id,
          order: maxOrder,
          status: 'not_started',
          completion_percentage: 0,
        });

      if (error) throw error;
      toast.success(`Deliverable "${item.name}" added!`);
      onAdded();
      onOpenChange(false);
    } catch (err: any) {
      console.error('Error adding deliverable:', err);
      toast.error(err.message || 'Failed to add deliverable');
    } finally {
      setAdding(null);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg max-h-[80vh] flex flex-col">
        <DialogHeader>
          <DialogTitle>Add Deliverable</DialogTitle>
        </DialogHeader>

        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search deliverables..."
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
            <p className="text-sm text-muted-foreground text-center py-8">No deliverables found.</p>
          ) : (
            filtered.map((item: any) => {
              const alreadyAdded = existingDeliverableIds.includes(item.id);
              return (
                <div
                  key={item.id}
                  className={`flex items-center gap-3 p-3 rounded-lg border transition-colors ${
                    alreadyAdded ? 'opacity-50 bg-muted/30' : 'hover:bg-muted/50 cursor-pointer'
                  }`}
                >
                  <div
                    className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0"
                    style={{ backgroundColor: `${item.color || '#6366f1'}20` }}
                  >
                    {item.icon_url ? (
                      <img src={item.icon_url} alt="" className="w-5 h-5" />
                    ) : (
                      <Layers className="w-4 h-4" style={{ color: item.color || '#6366f1' }} />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate">{item.name}</p>
                    {item.description && (
                      <p className="text-xs text-muted-foreground line-clamp-1">{item.description}</p>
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
                      onClick={() => handleAdd(item)}
                    >
                      {adding === item.id ? <Loader2 className="h-3 w-3 animate-spin" /> : 'Add'}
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
