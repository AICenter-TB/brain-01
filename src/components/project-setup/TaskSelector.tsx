import { useState, useEffect } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { supabase } from "@/integrations/supabase/client";
import { useNewProjectSetupStore } from "@/lib/stores/newProjectSetupStore";
import { Bot, Plus, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";
import AddAgentTaskModal from "./AddAgentTaskModal";

interface AgentTask {
  agentId: string;
  agentName: string;
  agentDescription: string | null;
  agentIcon: string | null;
  agentIconUrl: string | null;
  agentColor: string | null;
  isPlus: boolean;
  stageId: string;
  orderIndex: number;
}

interface TasksByDeliverable {
  deliverableId: string; // local instance id
  deliverableName: string;
  deliverableColor: string;
  templateCategoryId: string;
  tasks: AgentTask[];
}

const TaskSelector = () => {
  const [tasksByDeliverable, setTasksByDeliverable] = useState<TasksByDeliverable[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [addModalDeliverableId, setAddModalDeliverableId] = useState<string | null>(null);

  const {
    projectDeliverables,
    projectTasks,
    addTask,
    removeTask,
  } = useNewProjectSetupStore();

  // Fetch agents (tasks) for each selected deliverable
  useEffect(() => {
    if (projectDeliverables.length === 0) {
      setTasksByDeliverable([]);
      return;
    }

    const fetchTasks = async () => {
      setIsLoading(true);

      const categoryIds = projectDeliverables.map(d => d.templateCategoryId);

      // Get stages for these categories
      const { data: stages } = await supabase
        .from('stages')
        .select('id, name, category_id, order_index, agent_id')
        .in('category_id', categoryIds)
        .order('order_index', { ascending: true });

      if (!stages || stages.length === 0) {
        setTasksByDeliverable([]);
        setIsLoading(false);
        return;
      }

      // Get stage_agents
      const stageIds = stages.map(s => s.id);
      const { data: stageAgents } = await supabase
        .from('stage_agents')
        .select('id, stage_id, agent_id, order_index')
        .in('stage_id', stageIds)
        .order('order_index', { ascending: true });

      // Get unique agent IDs
      const agentIds = [...new Set(stageAgents?.map(sa => sa.agent_id) || [])];
      
      // Also include direct agent_id from stages
      const directAgentIds = stages.filter(s => s.agent_id).map(s => s.agent_id!);
      const allAgentIds = [...new Set([...agentIds, ...directAgentIds])];

      if (allAgentIds.length === 0) {
        setTasksByDeliverable([]);
        setIsLoading(false);
        return;
      }

      const { data: agents } = await supabase
        .from('agents')
        .select('id, name, description, icon, icone_url, color, is_plus, status')
        .in('id', allAgentIds)
        .eq('status', 'available');

      // Build tasks by deliverable
      const result: TasksByDeliverable[] = projectDeliverables.map(deliv => {
        const delivStages = stages.filter(s => s.category_id === deliv.templateCategoryId);
        const tasks: AgentTask[] = [];

        delivStages.forEach(stage => {
          const sAgents = stageAgents?.filter(sa => sa.stage_id === stage.id) || [];
          
          if (sAgents.length > 0) {
            sAgents.forEach(sa => {
              const agent = agents?.find(a => a.id === sa.agent_id);
              if (agent) {
                tasks.push({
                  agentId: agent.id,
                  agentName: agent.name,
                  agentDescription: agent.description,
                  agentIcon: agent.icon,
                  agentIconUrl: agent.icone_url,
                  agentColor: agent.color,
                  isPlus: agent.is_plus,
                  stageId: stage.id,
                  orderIndex: sa.order_index,
                });
              }
            });
          } else if (stage.agent_id) {
            // Direct agent reference
            const agent = agents?.find(a => a.id === stage.agent_id);
            if (agent) {
              tasks.push({
                agentId: agent.id,
                agentName: agent.name,
                agentDescription: agent.description,
                agentIcon: agent.icon,
                agentIconUrl: agent.icone_url,
                agentColor: agent.color,
                isPlus: agent.is_plus,
                stageId: stage.id,
                orderIndex: stage.order_index || 0,
              });
            }
          }
        });

        return {
          deliverableId: deliv.id,
          deliverableName: deliv.name,
          deliverableColor: deliv.color || '#6366f1',
          templateCategoryId: deliv.templateCategoryId,
          tasks,
        };
      });

      setTasksByDeliverable(result);
      setIsLoading(false);
    };

    fetchTasks();
  }, [projectDeliverables]);

  if (projectDeliverables.length === 0) return null;

  if (isLoading) {
    return (
      <div className="space-y-4">
        {[1, 2].map(i => (
          <Skeleton key={i} className="h-20 rounded-xl" />
        ))}
      </div>
    );
  }

  const isTaskSelected = (agentId: string, deliverableId: string) =>
    projectTasks.some(t => t.templateAgentId === agentId && t.deliverableId === deliverableId);

  const handleToggleTask = (task: AgentTask, deliverableId: string) => {
    const existing = projectTasks.find(
      t => t.templateAgentId === task.agentId && t.deliverableId === deliverableId
    );

    if (existing) {
      removeTask(existing.id);
    } else {
      addTask({
        id: crypto.randomUUID(),
        templateStageId: task.stageId,
        templateAgentId: task.agentId,
        deliverableId,
        name: task.agentName,
        description: task.agentDescription || undefined,
        isPlus: task.isPlus,
        isExternal: false,
        order: task.orderIndex,
        assigneeIds: [],
        startDate: null,
        endDate: null,
        color: task.agentColor || undefined,
        icon: task.agentIcon || undefined,
      });
    }
  };

  // Merge manually-added tasks (from modal) that aren't in the template list
  const mergedGroups = tasksByDeliverable.map(group => {
    const manualTasks = projectTasks
      .filter(pt => pt.deliverableId === group.deliverableId && !group.tasks.some(t => t.agentId === pt.templateAgentId))
      .map(pt => ({
        agentId: pt.templateAgentId,
        agentName: pt.name,
        agentDescription: pt.description || null,
        agentIcon: pt.icon || null,
        agentIconUrl: null,
        agentColor: pt.color || null,
        isPlus: pt.isPlus,
        stageId: pt.templateStageId || '',
        orderIndex: pt.order,
      } as AgentTask));
    return { ...group, tasks: [...group.tasks, ...manualTasks] };
  });

  const filteredGroups = mergedGroups.filter(g => g.tasks.length > 0);

  if (filteredGroups.length === 0) {
    return (
      <p className="text-sm text-muted-foreground italic">
        No tasks found for the selected deliverables.
      </p>
    );
  }

  return (
    <div className="space-y-5">
      {filteredGroups.map((group) => {
        const regularTasks = group.tasks.filter(t => !t.isPlus);
        const plusTasksList = group.tasks.filter(t => t.isPlus);

        return (
          <div key={group.deliverableId} className="space-y-2">
            {/* Deliverable header */}
            <div className="flex items-center gap-2">
              <div
                className="w-3 h-3 rounded-full shrink-0"
                style={{ backgroundColor: group.deliverableColor }}
              />
              <h4 className="text-sm font-semibold text-foreground">{group.deliverableName}</h4>
              <Badge variant="secondary" className="text-[10px] h-5">
                {group.tasks.length} tasks
              </Badge>
            </div>

            {/* Regular tasks as chips */}
            <div className="flex flex-wrap gap-2 pl-5">
              {regularTasks.map((task) => {
                const selected = isTaskSelected(task.agentId, group.deliverableId);
                return (
                  <button
                    key={`${task.stageId}-${task.agentId}`}
                    type="button"
                    onClick={() => handleToggleTask(task, group.deliverableId)}
                    className={cn(
                      "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-all duration-200",
                      selected
                        ? "border-primary bg-primary/10 text-primary shadow-sm"
                        : "border-border bg-card text-foreground hover:border-muted-foreground/40"
                    )}
                  >
                    <Bot className="w-3 h-3" />
                    {task.agentName}
                  </button>
                );
              })}
            </div>

            {/* Plus tasks */}
            {plusTasksList.length > 0 && (
              <div className="pl-5">
                <p className="text-[11px] text-muted-foreground mb-1.5 flex items-center gap-1">
                  <Sparkles className="w-3 h-3" />
                  Tasks Plus
                </p>
                <div className="flex flex-wrap gap-2">
                  {plusTasksList.map((task) => {
                    const selected = isTaskSelected(task.agentId, group.deliverableId);
                    return (
                      <button
                        key={`${task.stageId}-${task.agentId}`}
                        type="button"
                        onClick={() => handleToggleTask(task, group.deliverableId)}
                        className={cn(
                          "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-all duration-200",
                          selected
                            ? "border-amber-500 bg-amber-500/10 text-amber-600 dark:text-amber-400 shadow-sm"
                            : "border-border bg-card text-foreground hover:border-muted-foreground/40"
                        )}
                      >
                        <Plus className="w-3 h-3" />
                        {task.agentName}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
            {/* Add task button */}
            <div className="pl-5 pt-1">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 text-xs gap-1.5"
                onClick={() => {
                  setAddModalDeliverableId(group.deliverableId);
                  setAddModalOpen(true);
                }}
              >
                <Plus className="w-3.5 h-3.5" />
                Add Task
              </Button>
            </div>
          </div>
        );
      })}

      {/* Add Agent Task Modal */}
      <AddAgentTaskModal
        open={addModalOpen}
        onOpenChange={setAddModalOpen}
        alreadySelectedIds={
          addModalDeliverableId
            ? projectTasks.filter(t => t.deliverableId === addModalDeliverableId).map(t => t.templateAgentId)
            : []
        }
        onSelect={(agent) => {
          if (!addModalDeliverableId) return;
          const alreadyExists = projectTasks.some(
            t => t.templateAgentId === agent.id && t.deliverableId === addModalDeliverableId
          );
          if (alreadyExists) return;
          addTask({
            id: crypto.randomUUID(),
            templateStageId: '',
            templateAgentId: agent.id,
            deliverableId: addModalDeliverableId,
            name: agent.name,
            description: agent.description || undefined,
            isPlus: agent.is_plus,
            isExternal: false,
            order: projectTasks.filter(t => t.deliverableId === addModalDeliverableId).length,
            assigneeIds: [],
            startDate: null,
            endDate: null,
            color: agent.color || undefined,
            icon: agent.icon || undefined,
          });
        }}
      />
    </div>
  );
};

export default TaskSelector;
