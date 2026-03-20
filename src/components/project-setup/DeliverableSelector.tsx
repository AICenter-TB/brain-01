import { useState, useEffect, useMemo } from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { supabase } from "@/integrations/supabase/client";
import { useNewProjectSetupStore } from "@/lib/stores/newProjectSetupStore";
import { Package, Layers } from "lucide-react";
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
  taskCount?: number;
}

interface MethodologyInfo {
  id: string;
  name: string;
  color: string | null;
  icon_url: string | null;
  order_index: number;
}

const DeliverableSelector = () => {
  const [categories, setCategories] = useState<StageCategory[]>([]);
  const [methodologies, setMethodologies] = useState<MethodologyInfo[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  const {
    selectedMethodologyIds,
    projectDeliverables,
    addDeliverable,
    removeDeliverable,
    projectTasks,
  } = useNewProjectSetupStore();

  // Fetch stage_categories and methodology names when methodologies change
  useEffect(() => {
    if (selectedMethodologyIds.length === 0) {
      setCategories([]);
      setMethodologies([]);
      return;
    }

    const fetchCategories = async () => {
      setIsLoading(true);

      // Fetch categories and methodology info in parallel
      const [catsResult, methResult] = await Promise.all([
        supabase
          .from('stage_categories')
          .select('id, name, description, color, icon, icon_url, methodology_id, order_index')
          .in('methodology_id', selectedMethodologyIds)
          .order('order_index', { ascending: true }),
        supabase
          .from('methodologies')
          .select('id, name, color, icon_url, order_index')
          .in('id', selectedMethodologyIds)
          .order('order_index', { ascending: true }),
      ]);

      if (!methResult.error && methResult.data) {
        setMethodologies(methResult.data);
      }

      if (!catsResult.error && catsResult.data) {
        const cats = catsResult.data;
        const catIds = cats.map(c => c.id);

        const { data: stages } = await supabase
          .from('stages')
          .select('id, category_id')
          .in('category_id', catIds);

        const stageIds = stages?.map(s => s.id) || [];
        const { data: stageAgents } = stageIds.length > 0
          ? await supabase
              .from('stage_agents')
              .select('stage_id, agent_id')
              .in('stage_id', stageIds)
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
      }

      setIsLoading(false);
    };

    fetchCategories();
  }, [selectedMethodologyIds]);

  // Group categories by methodology
  const groupedByMethodology = useMemo(() => {
    if (methodologies.length <= 1) return null;

    return methodologies.map(m => ({
      methodology: m,
      categories: categories.filter(c => c.methodology_id === m.id),
    })).filter(g => g.categories.length > 0);
  }, [categories, methodologies]);

  if (selectedMethodologyIds.length === 0) {
    return null;
  }

  if (isLoading) {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {[1, 2, 3].map(i => (
          <Skeleton key={i} className="h-28 rounded-xl" />
        ))}
      </div>
    );
  }

  if (categories.length === 0) {
    return (
      <p className="text-sm text-muted-foreground italic">
        No deliverables found for the selected methodologies.
      </p>
    );
  }

  const isSelected = (catId: string) =>
    projectDeliverables.some(d => d.templateCategoryId === catId);

  const handleToggle = (cat: StageCategory) => {
    const existing = projectDeliverables.find(d => d.templateCategoryId === cat.id);
    if (existing) {
      removeDeliverable(existing.id);
    } else {
      addDeliverable({
        id: crypto.randomUUID(),
        templateCategoryId: cat.id,
        methodologyId: cat.methodology_id || '',
        name: cat.name,
        description: cat.description || undefined,
        color: cat.color || undefined,
        icon: cat.icon || undefined,
        iconUrl: cat.icon_url || undefined,
        assigneeIds: [],
      });
    }
  };

  const renderCard = (cat: StageCategory) => {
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
        style={selected ? {
          borderColor: color,
          backgroundColor: `${color}08`,
        } : undefined}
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
            </div>
            {cat.description && (
              <p className="text-[11px] text-muted-foreground line-clamp-2 mb-2">
                {cat.description}
              </p>
            )}
            <div className="flex items-center gap-2">
              <Badge variant="secondary" className="text-[10px] h-5">
                {cat.taskCount} tasks available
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
  };

  // Single methodology — no grouping needed
  if (!groupedByMethodology) {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {categories.map(renderCard)}
      </div>
    );
  }

  // Multiple methodologies — group with section headers
  return (
    <div className="space-y-6">
      {groupedByMethodology.map(({ methodology, categories: cats }) => {
        const methColor = methodology.color || '#6366f1';
        return (
          <div key={methodology.id} className="space-y-3">
            <div className="flex items-center gap-2.5">
              <div
                className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0"
                style={{ backgroundColor: `${methColor}18` }}
              >
                {methodology.icon_url ? (
                  <img src={methodology.icon_url} alt="" className="w-4 h-4 object-contain" />
                ) : (
                  <Layers className="w-4 h-4" style={{ color: methColor }} />
                )}
              </div>
              <h3 className="text-sm font-semibold text-foreground">{methodology.name}</h3>
              <Badge variant="outline" className="text-[10px] h-5 text-muted-foreground">
                {cats.length} deliverables
              </Badge>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {cats.map(renderCard)}
            </div>
          </div>
        );
      })}
    </div>
  );
};

export default DeliverableSelector;
