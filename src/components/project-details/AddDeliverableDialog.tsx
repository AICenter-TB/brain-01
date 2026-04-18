import { useState, useMemo, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { secureClient } from "@/lib/secureClient";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Loader2, Search, Layers, Check, Filter, Library, Plus } from "lucide-react";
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

const COLOR_OPTIONS = [
  '#6366f1', '#8b5cf6', '#ec4899', '#f43f5e',
  '#f97316', '#eab308', '#22c55e', '#14b8a6',
  '#3b82f6', '#06b6d4',
];

export function AddDeliverableDialog({
  open, onOpenChange, projectId, existingDeliverableIds, onAdded
}: AddDeliverableDialogProps) {
  // 'create' = simple title form (default); 'catalog' = pick from templates
  const [mode, setMode] = useState<'create' | 'catalog'>('create');

  // Custom block form
  const [blockName, setBlockName] = useState('');
  const [blockDescription, setBlockDescription] = useState('');
  const [blockColor, setBlockColor] = useState(COLOR_OPTIONS[0]);
  const [creating, setCreating] = useState(false);

  // Catalog state
  const [search, setSearch] = useState("");
  const [adding, setAdding] = useState<string | null>(null);
  const [activeFilter, setActiveFilter] = useState<string>("all");

  // Reset state on open
  useEffect(() => {
    if (open) {
      setMode('create');
      setBlockName('');
      setBlockDescription('');
      setBlockColor(COLOR_OPTIONS[0]);
      setSearch('');
      setActiveFilter('all');
    }
  }, [open]);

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
    enabled: open && mode === 'catalog',
    staleTime: 5 * 60 * 1000,
  });

  const filterOptions = useMemo(() => {
    const meths = new Set<string>();
    catalog.forEach(c => { if (c.methodology_name) meths.add(c.methodology_name); });
    return Array.from(meths).sort();
  }, [catalog]);

  const hasUncategorized = catalog.some(c => !c.methodology_name);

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

  // Get next order index
  const getNextOrder = async (): Promise<number> => {
    const { data: existing } = await secureClient
      .from('project_deliverables')
      .select('order')
      .eq('project_id', projectId)
      .order('order', { ascending: false })
      .limit(1)
      .execute();
    return (existing && existing.length > 0) ? (existing[0] as any).order + 1 : 0;
  };

  // Create custom block (no template)
  const handleCreateCustom = async () => {
    const name = blockName.trim();
    if (!name) {
      toast.error('Block title is required');
      return;
    }
    setCreating(true);
    try {
      const order = await getNextOrder();
      const { error } = await secureClient
        .from('project_deliverables')
        .insert({
          project_id: projectId,
          name,
          description: blockDescription.trim() || null,
          color: blockColor,
          icon: null,
          icon_url: null,
          template_category_id: null,
          order,
          status: 'not_started',
          completion_percentage: 0,
        });
      if (error) throw error;
      toast.success(`Block "${name}" created!`);
      onAdded();
      onOpenChange(false);
    } catch (err: any) {
      console.error('Error creating block:', err);
      toast.error(err.message || 'Failed to create block');
    } finally {
      setCreating(false);
    }
  };

  // Add from catalog
  const handleAddFromCatalog = async (item: DeliverableWithMethodology) => {
    setAdding(item.id);
    try {
      const order = await getNextOrder();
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
          order,
          status: 'not_started',
          completion_percentage: 0,
        });

      if (error) throw error;
      toast.success(`Block "${item.name}" added!`);
      onAdded();
      onOpenChange(false);
    } catch (err: any) {
      console.error('Error adding block:', err);
      toast.error(err.message || 'Failed to add block');
    } finally {
      setAdding(null);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg max-h-[85vh] flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Layers className="h-5 w-5 text-primary" />
            {mode === 'create' ? 'Add Block' : 'Choose Block from Catalog'}
          </DialogTitle>
        </DialogHeader>

        {mode === 'create' ? (
          /* ── Simple title form ── */
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="block-title">Block title <span className="text-destructive">*</span></Label>
              <Input
                id="block-title"
                placeholder="e.g., Discovery, Strategy, Launch..."
                value={blockName}
                onChange={(e) => setBlockName(e.target.value)}
                maxLength={120}
                autoFocus
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && blockName.trim() && !creating) handleCreateCustom();
                }}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="block-desc">Description (optional)</Label>
              <Textarea
                id="block-desc"
                placeholder="Briefly describe this block..."
                value={blockDescription}
                onChange={(e) => setBlockDescription(e.target.value)}
                rows={3}
                maxLength={500}
              />
            </div>

            <div className="space-y-2">
              <Label>Color</Label>
              <div className="flex flex-wrap gap-2">
                {COLOR_OPTIONS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setBlockColor(c)}
                    className={cn(
                      "w-7 h-7 rounded-full border-2 transition-all",
                      blockColor === c
                        ? "border-foreground scale-110 shadow-md"
                        : "border-transparent hover:scale-105"
                    )}
                    style={{ backgroundColor: c }}
                    aria-label={`Pick color ${c}`}
                  />
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 pt-2 border-t border-border">
              <button
                type="button"
                onClick={() => setMode('catalog')}
                className="text-xs text-primary hover:underline flex items-center gap-1"
              >
                <Library className="h-3 w-3" />
                Choose from catalog instead
              </button>
              <div className="flex gap-2">
                <Button variant="outline" onClick={() => onOpenChange(false)} disabled={creating}>
                  Cancel
                </Button>
                <Button onClick={handleCreateCustom} disabled={creating || !blockName.trim()}>
                  {creating ? <Loader2 className="h-4 w-4 animate-spin mr-1.5" /> : <Plus className="h-4 w-4 mr-1.5" />}
                  Create Block
                </Button>
              </div>
            </div>
          </div>
        ) : (
          /* ── Catalog picker ── */
          <>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search blocks..."
                value={search}
                onChange={e => setSearch(e.target.value)}
                className="pl-9"
              />
            </div>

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

            <div className="flex-1 overflow-y-auto space-y-4 min-h-0 max-h-[45vh] pr-1" style={{ scrollbarWidth: 'thin' }}>
              {isLoading ? (
                <div className="flex items-center justify-center py-10">
                  <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                </div>
              ) : grouped.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-8">No blocks found.</p>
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
                                onClick={() => handleAddFromCatalog(item)}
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

            <div className="flex items-center justify-between gap-2 pt-2 border-t border-border">
              <button
                type="button"
                onClick={() => setMode('create')}
                className="text-xs text-primary hover:underline flex items-center gap-1"
              >
                ← Back to custom block
              </button>
              <Button variant="outline" onClick={() => onOpenChange(false)}>
                Close
              </Button>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
