import { useState, useEffect } from "react";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Skeleton } from "@/components/ui/skeleton";
import { supabase } from "@/integrations/supabase/client";
import { useNewProjectSetupStore } from "@/lib/stores/newProjectSetupStore";
import { Package, Unlink } from "lucide-react";
import { cn } from "@/lib/utils";

interface StandaloneCategory {
  id: string;
  name: string;
  description: string | null;
  color: string | null;
  icon: string | null;
  icon_url: string | null;
  taskCount: number;
}

const StandaloneDeliverablesSection = () => {
  const [categories, setCategories] = useState<StandaloneCategory[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const {
    projectDeliverables,
    addDeliverable,
    removeDeliverable,
    projectTasks,
  } = useNewProjectSetupStore();

  useEffect(() => {
    const fetchStandalone = async () => {
      setIsLoading(true);

      const { data: cats, error } = await supabase
        .from('stage_categories')
        .select('id, name, description, color, icon, icon_url, methodology_id, order_index')
        .is('methodology_id', null)
        .order('order_index', { ascending: true });

      if (error || !cats || cats.length === 0) {
        setCategories([]);
        setIsLoading(false);
        return;
      }

      const catIds = cats.map(c => c.id);
      const { data: stages } = await supabase
        .from('stages')
        .select('id, category_id')
        .in('category_id', catIds);

      const stageIds = stages?.map(s => s.id) || [];
      const { data: stageAgents } = stageIds.length > 0
        ? await supabase.from('stage_agents').select('stage_id').in('stage_id', stageIds)
        : { data: [] };

      const countByCategory: Record<string, number> = {};
      stageAgents?.forEach(sa => {
        const stage = stages?.find(s => s.id === sa.stage_id);
        if (stage?.category_id) {
          countByCategory[stage.category_id] = (countByCategory[stage.category_id] || 0) + 1;
        }
      });

      setCategories(cats.map(c => ({
        ...c,
        taskCount: countByCategory[c.id] || 0,
      })));
      setIsLoading(false);
    };

    fetchStandalone();
  }, []);

  if (isLoading) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-6 w-48" />
        <Skeleton className="h-24 rounded-xl" />
      </div>
    );
  }

  if (categories.length === 0) return null;

  const isSelected = (catId: string) =>
    projectDeliverables.some(d => d.templateCategoryId === catId);

  const handleToggle = (cat: StandaloneCategory) => {
    const existing = projectDeliverables.find(d => d.templateCategoryId === cat.id);
    if (existing) {
      removeDeliverable(existing.id);
    } else {
      addDeliverable({
        id: crypto.randomUUID(),
        templateCategoryId: cat.id,
        methodologyId: '',
        name: cat.name,
        description: cat.description || undefined,
        color: cat.color || undefined,
        icon: cat.icon || undefined,
        iconUrl: cat.icon_url || undefined,
        assigneeIds: [],
      });
    }
  };

  return (
    <div className="space-y-3">
      <h3 className="text-base font-semibold text-foreground flex items-center gap-2">
        <Unlink className="w-4 h-4 text-muted-foreground" />
        Standalone Deliverables
      </h3>
      <p className="text-xs text-muted-foreground -mt-1">
        Deliverables not attached to any methodology — can be added independently.
      </p>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {categories.map((cat) => {
          const selected = isSelected(cat.id);
          const color = cat.color || '#6366f1';
          const deliverable = projectDeliverables.find(d => d.templateCategoryId === cat.id);
          const selectedTaskCount = deliverable
            ? projectTasks.filter(t => t.deliverableId === deliverable.id).length
            : 0;

          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => handleToggle(cat)}
              className={cn(
                "relative flex flex-col p-4 rounded-xl border-2 transition-all duration-200 text-left",
                selected
                  ? "shadow-md"
                  : "border-border hover:border-muted-foreground/30 bg-card"
              )}
              style={selected ? { borderColor: color, backgroundColor: `${color}08` } : undefined}
            >
              <div className="flex items-start gap-3">
                <div className="pt-0.5">
                  <Checkbox checked={selected} className="pointer-events-none" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1">
                    <div
                      className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0"
                      style={{ backgroundColor: `${color}20` }}
                    >
                      {cat.icon_url ? (
                        <img src={cat.icon_url} alt="" className="w-4 h-4 object-contain" />
                      ) : (
                        <Package className="w-3.5 h-3.5" style={{ color }} />
                      )}
                    </div>
                    <h4 className="font-semibold text-sm text-foreground truncate">{cat.name}</h4>
                    <Badge variant="outline" className="text-[9px] px-1.5 py-0 shrink-0 text-muted-foreground">
                      Standalone
                    </Badge>
                  </div>
                  {cat.description && (
                    <p className="text-[11px] text-muted-foreground line-clamp-2 mb-2">{cat.description}</p>
                  )}
                  <div className="flex items-center gap-2">
                    <Badge variant="secondary" className="text-[10px] h-5">
                      {cat.taskCount} tasks
                    </Badge>
                    {selected && selectedTaskCount > 0 && (
                      <Badge className="text-[10px] h-5 bg-primary/10 text-primary border-0">
                        {selectedTaskCount} selected
                      </Badge>
                    )}
                  </div>
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};

export default StandaloneDeliverablesSection;
