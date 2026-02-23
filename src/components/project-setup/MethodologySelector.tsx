import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Skeleton } from "@/components/ui/skeleton";
import { supabase } from "@/integrations/supabase/client";
import { useNewProjectSetupStore } from "@/lib/stores/newProjectSetupStore";
import { Layers } from "lucide-react";
import { cn } from "@/lib/utils";

interface Methodology {
  id: string;
  name: string;
  description: string | null;
  icon: string | null;
  icon_url: string | null;
  color: string | null;
  order_index: number;
}

const MethodologySelector = () => {
  const [methodologies, setMethodologies] = useState<Methodology[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const { selectedMethodologyIds, toggleMethodology } = useNewProjectSetupStore();

  useEffect(() => {
    const fetchMethodologies = async () => {
      const { data, error } = await supabase
        .from('methodologies')
        .select('id, name, description, icon, icon_url, color, order_index')
        .order('order_index', { ascending: true });

      if (!error && data) {
        setMethodologies(data);
      }
      setIsLoading(false);
    };
    fetchMethodologies();
  }, []);

  if (isLoading) {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {[1, 2, 3, 4].map(i => (
          <Skeleton key={i} className="h-24 rounded-xl" />
        ))}
      </div>
    );
  }

  if (methodologies.length === 0) {
    return (
      <p className="text-sm text-muted-foreground italic">
        No methodologies configured. Please set up methodologies in AI Center first.
      </p>
    );
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
      {methodologies.map((m) => {
        const isSelected = selectedMethodologyIds.includes(m.id);
        const color = m.color || '#6366f1';

        return (
          <button
            key={m.id}
            type="button"
            onClick={() => toggleMethodology(m.id)}
            className={cn(
              "relative flex items-start gap-3 p-4 rounded-xl border-2 transition-all duration-200 text-left",
              isSelected
                ? "border-current shadow-md"
                : "border-border hover:border-muted-foreground/30 bg-card"
            )}
            style={isSelected ? {
              borderColor: color,
              backgroundColor: `${color}10`,
            } : undefined}
          >
            <div className="pt-0.5">
              <Checkbox
                checked={isSelected}
                className="pointer-events-none"
              />
            </div>

            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 mb-1">
                <div
                  className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
                  style={{ backgroundColor: `${color}20` }}
                >
                  {m.icon_url ? (
                    <img src={m.icon_url} alt="" className="w-5 h-5 object-contain" />
                  ) : (
                    <Layers className="w-4 h-4" style={{ color }} />
                  )}
                </div>
                <h4 className="font-semibold text-sm text-foreground">{m.name}</h4>
              </div>
              {m.description && (
                <p className="text-xs text-muted-foreground line-clamp-2">
                  {m.description}
                </p>
              )}
            </div>
          </button>
        );
      })}
    </div>
  );
};

export default MethodologySelector;
