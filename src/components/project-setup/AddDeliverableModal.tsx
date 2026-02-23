import { useState, useEffect } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Skeleton } from "@/components/ui/skeleton";
import { Package, Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";

interface StageCategory {
  id: string;
  name: string;
  description: string | null;
  color: string | null;
  icon: string | null;
  icon_url: string | null;
  methodology_id: string | null;
  order_index: number;
  taskCount: number;
}

interface AddDeliverableModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  methodologyIds: string[];
  alreadySelectedCategoryIds: string[];
  onSelect: (category: StageCategory) => void;
}

const AddDeliverableModal = ({
  open,
  onOpenChange,
  methodologyIds,
  alreadySelectedCategoryIds,
  onSelect,
}: AddDeliverableModalProps) => {
  const [categories, setCategories] = useState<StageCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");

  useEffect(() => {
    if (!open) return;

    const fetchCategories = async () => {
      setLoading(true);

      // Fetch ALL stage categories (any methodology)
      let query = supabase
        .from("stage_categories")
        .select("id, name, description, color, icon, icon_url, methodology_id, order_index")
        .order("order_index", { ascending: true });

      const { data: cats, error } = await query;

      if (error || !cats) {
        setCategories([]);
        setLoading(false);
        return;
      }

      // Count tasks per category
      const catIds = cats.map((c) => c.id);
      const { data: stages } = await supabase
        .from("stages")
        .select("id, category_id")
        .in("category_id", catIds);

      const stageIds = stages?.map((s) => s.id) || [];
      const { data: stageAgents } =
        stageIds.length > 0
          ? await supabase
              .from("stage_agents")
              .select("stage_id, agent_id")
              .in("stage_id", stageIds)
          : { data: [] };

      const countByCategory: Record<string, number> = {};
      stageAgents?.forEach((sa) => {
        const stage = stages?.find((s) => s.id === sa.stage_id);
        if (stage?.category_id) {
          countByCategory[stage.category_id] = (countByCategory[stage.category_id] || 0) + 1;
        }
      });

      setCategories(
        cats.map((c) => ({
          ...c,
          taskCount: countByCategory[c.id] || 0,
        }))
      );
      setLoading(false);
    };

    fetchCategories();
  }, [open, methodologyIds]);

  const filteredCategories = categories.filter((cat) => {
    const search = searchTerm.toLowerCase().trim();
    if (!search) return true;
    return (
      cat.name.toLowerCase().includes(search) ||
      cat.description?.toLowerCase().includes(search)
    );
  });

  const handleSelect = (cat: StageCategory) => {
    onSelect(cat);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[80vh] overflow-hidden flex flex-col">
        <DialogHeader>
          <DialogTitle className="text-xl font-semibold">Add Deliverable</DialogTitle>
          <DialogDescription>
            Select a deliverable from the available templates to add to your project.
          </DialogDescription>
        </DialogHeader>

        {/* Search */}
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input
            placeholder="Search deliverables..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-10"
          />
        </div>

        {/* List */}
        <div className="flex-1 overflow-y-auto space-y-3 mt-2 pr-1">
          {loading ? (
            <div className="space-y-3">
              {[1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-20 rounded-xl" />
              ))}
            </div>
          ) : filteredCategories.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground text-sm">
              No deliverables found.
            </div>
          ) : (
            filteredCategories.map((cat) => {
              const alreadyAdded = alreadySelectedCategoryIds.includes(cat.id);
              const color = cat.color || "#6366f1";

              return (
                <button
                  key={cat.id}
                  type="button"
                  disabled={alreadyAdded}
                  onClick={() => !alreadyAdded && handleSelect(cat)}
                  className={cn(
                    "w-full flex items-start gap-3 p-4 rounded-xl border-2 transition-all duration-200 text-left",
                    alreadyAdded
                      ? "border-border bg-muted/50 opacity-60 cursor-not-allowed"
                      : "border-border hover:shadow-md bg-card cursor-pointer"
                  )}
                  style={
                    !alreadyAdded
                      ? { ["--hover-border" as string]: color }
                      : undefined
                  }
                  onMouseEnter={(e) => {
                    if (!alreadyAdded)
                      (e.currentTarget as HTMLElement).style.borderColor = color;
                  }}
                  onMouseLeave={(e) => {
                    if (!alreadyAdded)
                      (e.currentTarget as HTMLElement).style.borderColor = "";
                  }}
                >
                  {/* Icon */}
                  <div
                    className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 mt-0.5"
                    style={{ backgroundColor: `${color}20` }}
                  >
                    {cat.icon_url ? (
                      <img src={cat.icon_url} alt="" className="w-5 h-5 object-contain" />
                    ) : (
                      <Package className="w-4 h-4" style={{ color }} />
                    )}
                  </div>

                  {/* Content */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <h4 className="font-semibold text-sm text-foreground">{cat.name}</h4>
                      {alreadyAdded && (
                        <Badge variant="secondary" className="text-[10px] h-5">
                          Already added
                        </Badge>
                      )}
                    </div>
                    {cat.description && (
                      <p className="text-xs text-muted-foreground line-clamp-2 mb-2">
                        {cat.description}
                      </p>
                    )}
                    <Badge variant="outline" className="text-[10px] h-5">
                      {cat.taskCount} tasks
                    </Badge>
                  </div>

                  {/* Color indicator */}
                  <div
                    className="w-3 h-3 rounded-full shrink-0 mt-1.5"
                    style={{ backgroundColor: color }}
                  />
                </button>
              );
            })
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default AddDeliverableModal;
