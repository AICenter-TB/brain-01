import { useState, useEffect } from "react";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { supabase } from "@/integrations/supabase/client";
import { useNewProjectSetupStore } from "@/lib/stores/newProjectSetupStore";
import { Bot, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";

interface FreeAgent {
  id: string;
  stageAgentId: string;
  name: string;
  description: string | null;
  icon: string | null;
  iconUrl: string | null;
  color: string | null;
  isPlus: boolean;
  category: string;
}

const FREE_TASK_DELIVERABLE_ID = '__free_tasks__';

const FreeTasksSection = () => {
  const [freeAgents, setFreeAgents] = useState<FreeAgent[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const {
    projectTasks,
    addTask,
    removeTask,
  } = useNewProjectSetupStore();

  useEffect(() => {
    const fetchFreeTasks = async () => {
      setIsLoading(true);

      // Get all stage_agents
      const { data: allSA } = await supabase
        .from('stage_agents')
        .select('id, stage_id, agent_id, order_index, agent:agents(id, name, description, icon, icone_url, color, is_plus, status, category)')
        .order('order_index');

      if (!allSA || allSA.length === 0) {
        setFreeAgents([]);
        setIsLoading(false);
        return;
      }

      // Get all stages to find which have no category
      const stageIds = [...new Set(allSA.map(sa => sa.stage_id))];
      const { data: stages } = await supabase
        .from('stages')
        .select('id, category_id')
        .in('id', stageIds);

      const stagesWithNoCategory = new Set(
        (stages || []).filter(s => !s.category_id).map(s => s.id)
      );

      const free = allSA
        .filter((sa: any) => sa.agent && stagesWithNoCategory.has(sa.stage_id) && sa.agent.status === 'available')
        .map((sa: any) => ({
          id: sa.agent.id,
          stageAgentId: sa.id,
          name: sa.agent.name,
          description: sa.agent.description,
          icon: sa.agent.icon,
          iconUrl: sa.agent.icone_url,
          color: sa.agent.color,
          isPlus: sa.agent.is_plus,
          category: sa.agent.category,
        }));

      setFreeAgents(free);
      setIsLoading(false);
    };

    fetchFreeTasks();
  }, []);

  if (isLoading) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-6 w-32" />
        <Skeleton className="h-16 rounded-xl" />
      </div>
    );
  }

  if (freeAgents.length === 0) return null;

  const isSelected = (agentId: string) =>
    projectTasks.some(t => t.templateAgentId === agentId && t.deliverableId === FREE_TASK_DELIVERABLE_ID);

  const handleToggle = (agent: FreeAgent) => {
    const existing = projectTasks.find(
      t => t.templateAgentId === agent.id && t.deliverableId === FREE_TASK_DELIVERABLE_ID
    );

    if (existing) {
      removeTask(existing.id);
    } else {
      addTask({
        id: crypto.randomUUID(),
        templateStageId: undefined,
        templateAgentId: agent.id,
        deliverableId: FREE_TASK_DELIVERABLE_ID,
        name: agent.name,
        description: agent.description || undefined,
        isPlus: agent.isPlus,
        isExternal: false,
        order: 0,
        assigneeId: null,
        startDate: null,
        endDate: null,
        color: agent.color || undefined,
        icon: agent.icon || undefined,
      });
    }
  };

  const regularAgents = freeAgents.filter(a => !a.isPlus);
  const plusAgents = freeAgents.filter(a => a.isPlus);

  return (
    <div className="space-y-3">
      <h3 className="text-base font-semibold text-foreground flex items-center gap-2">
        <Bot className="w-4 h-4 text-muted-foreground" />
        Free Tasks
      </h3>
      <p className="text-xs text-muted-foreground -mt-1">
        Tasks not attached to any deliverable — can be added independently to the project.
      </p>

      <div className="flex flex-wrap gap-2">
        {regularAgents.map((agent) => {
          const selected = isSelected(agent.id);
          return (
            <button
              key={agent.stageAgentId}
              type="button"
              onClick={() => handleToggle(agent)}
              className={cn(
                "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-all duration-200",
                selected
                  ? "border-primary bg-primary/10 text-primary shadow-sm"
                  : "border-border bg-card text-foreground hover:border-muted-foreground/40"
              )}
            >
              <Bot className="w-3 h-3" />
              {agent.name}
            </button>
          );
        })}
      </div>

      {plusAgents.length > 0 && (
        <div>
          <p className="text-[11px] text-muted-foreground mb-1.5 flex items-center gap-1">
            <Sparkles className="w-3 h-3" />
            Free Tasks Plus
          </p>
          <div className="flex flex-wrap gap-2">
            {plusAgents.map((agent) => {
              const selected = isSelected(agent.id);
              return (
                <button
                  key={agent.stageAgentId}
                  type="button"
                  onClick={() => handleToggle(agent)}
                  className={cn(
                    "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-all duration-200",
                    selected
                      ? "border-amber-500 bg-amber-500/10 text-amber-600 dark:text-amber-400 shadow-sm"
                      : "border-border bg-card text-foreground hover:border-muted-foreground/40"
                  )}
                >
                  <Sparkles className="w-3 h-3" />
                  {agent.name}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

export default FreeTasksSection;
