import { useState, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { secureClient } from "@/lib/secureClient";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Loader2, Search, Layers, Check, Filter } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

interface AddDeliverableDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: string;
  existingDeliverableIds: string[];
  onAdded: () => void;
}

interface DeliverableWithMethodology {
  id: string;
  name: string;
  description: string | null;
  icon: string | null;
  icon_url: string | null;
  color: string | null;
  methodology_name: string | null;
}

export function AddDeliverableDialog({
  open, onOpenChange, projectId, existingDeliverableIds, onAdded
}: AddDeliverableDialogProps) {
  const [search, setSearch] = useState("");
  const [adding, setAdding] = useState<string | null>(null);
  const [activeFilter, setActiveFilter] = useState<string>("all");

  const { data: catalog = [], isLoading } = useQuery({
    queryKey: ['stage-categories-catalog-with-methodology'],
    queryFn: async () => {
      const { data, error } = await secureClient
        .from('stage_categories')
        .select('id, name, description, icon, icon_url, color, methodology_id, methodologies:methodologies!left(name)')
        .order('name')
        .execute();
      if (error) throw error;
      return (data || []).map((c: any) => ({
        id: c.id,
        name: c.name,
        description: c.description,
        icon: c.icon,
        icon_url: c.icon_url,
        color: c.color,
        methodology_name: c.methodologies?.name || null,
      })) as DeliverableWithMethodology[];
    },
    enabled: open,
    staleTime: 5 * 60 * 1000,
  });

  // Build methodology filter options
  const filterOptions = useMemo(() => {
    const meths = new Set<string>();
    catalog.forEach(c => { if (c.methodology_name) meths.add(c.methodology_name); });
    return Array.from(meths).sort();
  }, [catalog]);

  const hasUncategorized = catalog.some(c => !c.methodology_name);

  // Filter + search
  const filtered = useMemo(() => {
    return catalog.filter(c => {
      if (activeFilter !== "all") {
        if (activeFilter === "uncategorized") {
          if (c.methodology_name) return false;
        } else {
          if (c.methodology_name !== activeFilter) return false;
        }
      }
      if (search.trim()) {
        const q = search.toLowerCase();
        return c.name?.toLowerCase().includes(q) || c.description?.toLowerCase().includes(q) || c.methodology_name?.toLowerCase().includes(q);
      }
      return true;
    });
  }, [catalog, activeFilter, search]);

  // Group by methodology
  const grouped = useMemo(() => {
    const groups: Record<string, DeliverableWithMethodology[]> = {};
    filtered.forEach(c => {
      const key = c.methodology_name || "Uncategorized";
      if (!groups[key]) groups[key] = [];
      groups[key].push(c);
    });
    return Object.entries(groups).sort(([a], [b]) => {
      if (a === "Uncategorized") return 1;
      if (b === "Uncategorized") return -1;
      return a.localeCompare(b);
    });
  }, [filtered]);

  const handleAdd = async (item: DeliverableWithMethodology) => {
    setAdding(item.id);
    try {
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

        {/* Search */}
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search deliverables..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>

        {/* Filter tabs by methodology */}
        {filterOptions.length > 0 && (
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
              All ({catalog.length})
            </button>
            {filterOptions.map(m => {
              const count = catalog.filter(c => c.methodology_name === m).length;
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
        )}

        {/* Deliverable list grouped by methodology */}
        <div className="flex-1 overflow-y-auto space-y-4 min-h-0 max-h-[50vh] pr-1" style={{ scrollbarWidth: 'thin' }}>
          {isLoading ? (
            <div className="flex items-center justify-center py-10">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : grouped.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-8">No deliverables found.</p>
          ) : (
            grouped.map(([groupName, items]) => (
              <div key={groupName}>
                <div className="flex items-center gap-2 mb-2 sticky top-0 bg-background/95 backdrop-blur-sm py-1 z-10">
                  <Badge variant="outline" className="text-[10px] font-semibold capitalize">
                    {groupName}
                  </Badge>
                  <span className="text-[10px] text-muted-foreground">({items.length})</span>
                </div>
                <div className="space-y-1.5">
                  {items.map((item) => {
                    const alreadyAdded = existingDeliverableIds.includes(item.id);
                    return (
                      <div
                        key={item.id}
                        className={cn(
                          "flex items-center gap-3 p-3 rounded-lg border transition-colors",
                          alreadyAdded ? "opacity-50 bg-muted/30" : "hover:bg-muted/50"
                        )}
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
