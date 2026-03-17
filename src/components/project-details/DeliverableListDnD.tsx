import React, { useState, useCallback } from "react";
import {
  DndContext,
  DragOverlay,
  closestCorners,
  PointerSensor,
  useSensor,
  useSensors,
  useDroppable,
  useDraggable,
  type DragStartEvent,
  type DragEndEvent,
} from "@dnd-kit/core";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Brain, GripVertical, Layers, Plus, Package } from "lucide-react";
import { toast } from "sonner";
import { secureClient } from "@/lib/secureClient";
import type { ProjectDeliverable, ProjectTask } from "@/hooks/useProjectDetails";
import { StageCard, StageCardProps } from "@/components/project-details/StageCard";

// ─── Draggable Task Wrapper (wraps each task inside StageCard) ───
export function DraggableTaskWrapper({ taskId, children }: { taskId: string; children: React.ReactNode }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: `task_${taskId}` });

  return (
    <div ref={setNodeRef} className={`relative ${isDragging ? "opacity-30" : ""}`}>
      <div
        className="absolute left-1 top-1/2 -translate-y-1/2 z-10 cursor-grab active:cursor-grabbing p-1 rounded-md hover:bg-muted/60 transition-colors"
        {...attributes}
        {...listeners}
      >
        <GripVertical className="w-3.5 h-3.5 text-muted-foreground" />
      </div>
      <div className="pl-6">
        {children}
      </div>
    </div>
  );
}

// ─── Droppable Deliverable Wrapper ───
function DroppableDeliverable({ deliverableId, children }: { deliverableId: string; children: React.ReactNode }) {
  const { setNodeRef, isOver } = useDroppable({ id: `deliverable_${deliverableId}` });

  return (
    <div ref={setNodeRef} className={`transition-all rounded-xl ${isOver ? "ring-2 ring-primary/40 bg-primary/5" : ""}`}>
      {children}
    </div>
  );
}

// ─── Free Tasks Drop Zone ───
function FreeTasksDropZone({ freeTasks, onTaskClick, children }: {
  freeTasks: ProjectTask[];
  onTaskClick?: (task: ProjectTask) => void;
  children?: React.ReactNode;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: "free_tasks" });

  return (
    <div
      ref={setNodeRef}
      className={`rounded-xl border-2 border-dashed transition-all ${
        isOver ? "border-primary bg-primary/5" : "border-border bg-card/50"
      }`}
    >
      <div className="px-5 py-4 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Package className="w-5 h-5 text-muted-foreground" />
          <h3 className="font-semibold text-base text-muted-foreground">Free Tasks</h3>
          <Badge variant="secondary" className="text-xs">{freeTasks.length}</Badge>
          <span className="text-xs text-muted-foreground ml-1">Tasks not assigned to any deliverable</span>
        </div>
      </div>
      {(freeTasks.length > 0 || isOver) && (
        <div className="px-5 pb-4 space-y-2">
          {children}
          {freeTasks.length === 0 && isOver && (
            <div className="text-center py-4 text-xs text-muted-foreground italic">
              Drop task here to make it a free task
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ─── Free Task Card ───
function FreeTaskCard({ task, isDragging, onTaskClick }: {
  task: ProjectTask; isDragging?: boolean; onTaskClick?: (task: ProjectTask) => void;
}) {
  return (
    <div
      className={`rounded-lg border bg-card p-3 flex items-center gap-3 transition-all ${
        isDragging ? "shadow-lg ring-2 ring-primary/30 opacity-90 rotate-1" : "shadow-sm hover:shadow-md"
      }`}
    >
      <GripVertical className="w-3.5 h-3.5 text-muted-foreground/50 flex-shrink-0 cursor-grab" />
      <div className="w-8 h-8 rounded-full bg-muted flex items-center justify-center flex-shrink-0">
        <Brain className="h-4 w-4 text-muted-foreground" />
      </div>
      <div className="min-w-0 flex-1">
        <button onClick={() => onTaskClick?.(task)} className="font-medium text-sm hover:text-primary transition-colors text-left">
          {task.name}
        </button>
        {task.description && <p className="text-xs text-muted-foreground line-clamp-1">{task.description}</p>}
      </div>
      {task.is_plus && <Badge variant="outline" className="text-[10px] px-1.5 py-0 border-primary/30 text-primary">Plus</Badge>}
    </div>
  );
}

// ─── Draggable Free Task ───
function DraggableFreeTask({ task, onTaskClick }: { task: ProjectTask; onTaskClick?: (task: ProjectTask) => void }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: `task_${task.id}` });

  return (
    <div ref={setNodeRef} {...listeners} {...attributes} className={isDragging ? "opacity-30" : ""}>
      <FreeTaskCard task={task} onTaskClick={onTaskClick} />
    </div>
  );
}

// ─── Main DnD List Component ───
interface DeliverableListDnDProps {
  deliverables: ProjectDeliverable[];
  freeTasks: ProjectTask[];
  projectId: string;
  onRefresh: () => void;
  onTaskClick?: (task: ProjectTask) => void;
  stageCardProps: Omit<StageCardProps, "deliverable" | "index">;
  renderStageCard: (deliverable: ProjectDeliverable, index: number) => React.ReactNode;
}

export function DeliverableListDnD({
  deliverables, freeTasks, projectId, onRefresh, onTaskClick, renderStageCard,
}: DeliverableListDnDProps) {
  const [activeTaskId, setActiveTaskId] = useState<string | null>(null);
  const [isMoving, setIsMoving] = useState(false);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } })
  );

  // Find active task info for overlay
  const allTasks = [
    ...deliverables.flatMap(d => (d.project_tasks || []).map(t => ({ ...t, _deliverableName: d.name, _deliverableColor: d.color }))),
    ...freeTasks.map(t => ({ ...t, _deliverableName: null as string | null, _deliverableColor: null as string | null })),
  ];
  const activeTask = activeTaskId ? allTasks.find(t => `task_${t.id}` === activeTaskId) : null;

  const handleDragStart = useCallback((event: DragStartEvent) => {
    setActiveTaskId(event.active.id as string);
  }, []);

  const handleDragEnd = useCallback(async (event: DragEndEvent) => {
    setActiveTaskId(null);
    const { active, over } = event;
    if (!over) return;

    const taskId = (active.id as string).replace("task_", "");
    const overId = over.id as string;

    // Determine target
    let newDeliverableId: string | null = null;
    if (overId === "free_tasks") {
      newDeliverableId = null;
    } else if (overId.startsWith("deliverable_")) {
      newDeliverableId = overId.replace("deliverable_", "");
    } else if (overId.startsWith("task_")) {
      // Dropped on another task — find its deliverable
      const overTaskId = overId.replace("task_", "");
      const targetDeliverable = deliverables.find(d => d.project_tasks?.some(t => t.id === overTaskId));
      newDeliverableId = targetDeliverable?.id || null;
      // Check if target task is a free task
      if (!targetDeliverable && freeTasks.some(t => t.id === overTaskId)) {
        newDeliverableId = null;
      }
    } else {
      return;
    }

    // Find current deliverable of the task
    const currentDeliverable = deliverables.find(d => d.project_tasks?.some(t => t.id === taskId));
    const currentDeliverableId = currentDeliverable?.id || null;

    // If same deliverable, do nothing
    if (currentDeliverableId === newDeliverableId) return;

    setIsMoving(true);
    try {
      const { error } = await secureClient
        .from("project_tasks")
        .eq("id", taskId)
        .update({ deliverable_id: newDeliverableId });

      if (error) throw error;

      const targetName = newDeliverableId
        ? deliverables.find(d => d.id === newDeliverableId)?.name || "deliverable"
        : "Free Tasks";
      toast.success(`Task moved to ${targetName}`);
      onRefresh();
    } catch (err) {
      console.error("Error moving task:", err);
      toast.error("Failed to move task");
    } finally {
      setIsMoving(false);
    }
  }, [deliverables, freeTasks, projectId, onRefresh]);

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCorners}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
    >
      <div className="space-y-4">
        {deliverables.map((d, i) => (
          <DroppableDeliverable key={d.id} deliverableId={d.id}>
            {renderStageCard(d, i)}
          </DroppableDeliverable>
        ))}
      </div>

      {/* Free Tasks Section */}
      <div className="mt-4">
        <FreeTasksDropZone freeTasks={freeTasks} onTaskClick={onTaskClick}>
          {freeTasks.map(task => (
            <DraggableFreeTask key={task.id} task={task} onTaskClick={onTaskClick} />
          ))}
        </FreeTasksDropZone>
      </div>

      {/* Drag Overlay */}
      <DragOverlay dropAnimation={{ duration: 200, easing: "ease-out" }}>
        {activeTask ? (
          <div className="w-[300px]">
            <div className="rounded-lg border bg-card p-3 shadow-lg ring-2 ring-primary/30 rotate-1">
              <div className="flex items-center gap-2">
                <GripVertical className="w-3.5 h-3.5 text-muted-foreground" />
                <Brain className="h-4 w-4 text-primary" />
                <span className="text-sm font-medium">{activeTask.name}</span>
              </div>
              {activeTask._deliverableName && (
                <div className="flex items-center gap-1 mt-1 ml-5">
                  <div className="w-2 h-2 rounded-full" style={{ backgroundColor: activeTask._deliverableColor || "hsl(var(--primary))" }} />
                  <span className="text-[10px] text-muted-foreground">{activeTask._deliverableName}</span>
                </div>
              )}
            </div>
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}
