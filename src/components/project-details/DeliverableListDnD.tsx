import React, { useCallback, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  closestCorners,
  pointerWithin,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { Badge } from "@/components/ui/badge";
import { Brain, GripVertical, Package } from "lucide-react";
import { toast } from "sonner";
import { secureClient } from "@/lib/secureClient";
import type { ProjectDeliverable, ProjectTask } from "@/hooks/useProjectDetails";
import {
  DraggableTaskWrapper,
  FREE_TASKS_DROP_ID,
  getDeliverableDropId,
  parseDeliverableDropId,
  parseTaskDragId,
  useTaskDragDrop,
} from "@/components/project-details/taskDnd";

export { DraggableTaskWrapper } from "@/components/project-details/taskDnd";

function DroppableDeliverable({
  deliverableId,
  children,
}: {
  deliverableId: string;
  children: React.ReactNode;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: getDeliverableDropId(deliverableId) });

  return (
    <div
      ref={setNodeRef}
      className={`rounded-xl transition-all ${isOver ? "ring-2 ring-primary/40 bg-primary/5" : ""}`}
    >
      {children}
    </div>
  );
}

function FreeTasksDropZone({
  freeTasks,
  children,
}: {
  freeTasks: ProjectTask[];
  children?: React.ReactNode;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: FREE_TASKS_DROP_ID });

  return (
    <div
      ref={setNodeRef}
      className={`rounded-xl border-2 border-dashed transition-all ${
        isOver ? "border-primary bg-primary/5" : "border-border bg-card/50"
      }`}
    >
      <div className="flex items-center justify-between px-5 py-4">
        <div className="flex items-center gap-2">
          <Package className="h-5 w-5 text-muted-foreground" />
          <h3 className="text-base font-semibold text-muted-foreground">Free Tasks</h3>
          <Badge variant="secondary" className="text-xs">
            {freeTasks.length}
          </Badge>
          <span className="ml-1 text-xs text-muted-foreground">
            Tasks not assigned to any deliverable
          </span>
        </div>
      </div>

      <div className="space-y-2 px-5 pb-4 min-h-24">
        {children}
        {freeTasks.length === 0 && (
          <div className="flex min-h-16 items-center justify-center rounded-lg border border-dashed border-border/70 bg-background/60 px-4 text-center text-xs italic text-muted-foreground">
            {isOver
              ? "Drop task here to make it a free task"
              : "Drag tasks here to keep them without a deliverable"}
          </div>
        )}
      </div>
    </div>
  );
}

function FreeTaskCard({
  task,
  onTaskClick,
  dragHandleProps,
  isDragging = false,
  isOver = false,
}: {
  task: ProjectTask;
  onTaskClick?: (task: ProjectTask) => void;
  dragHandleProps: React.HTMLAttributes<HTMLDivElement>;
  isDragging?: boolean;
  isOver?: boolean;
}) {
  return (
    <div
      className={`flex items-center gap-3 rounded-lg border bg-card p-3 transition-all ${
        isDragging ? "rotate-1 opacity-90 shadow-lg ring-2 ring-primary/30" : "shadow-sm hover:shadow-md"
      } ${isOver ? "ring-2 ring-primary/30 bg-primary/5" : ""}`}
    >
      <div
        {...dragHandleProps}
        className="cursor-grab rounded-md p-1 text-muted-foreground/50 transition-colors active:cursor-grabbing hover:bg-muted/60 touch-none select-none"
      >
        <GripVertical className="h-3.5 w-3.5 flex-shrink-0" />
      </div>
      <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-muted">
        <Brain className="h-4 w-4 text-muted-foreground" />
      </div>
      <div className="min-w-0 flex-1">
        <button
          type="button"
          onClick={() => onTaskClick?.(task)}
          className="text-left text-sm font-medium transition-colors hover:text-primary"
        >
          {task.name}
        </button>
        {task.description && (
          <p className="line-clamp-1 text-xs text-muted-foreground">{task.description}</p>
        )}
      </div>
      {task.is_plus && (
        <Badge variant="outline" className="border-primary/30 px-1.5 py-0 text-[10px] text-primary">
          Plus
        </Badge>
      )}
    </div>
  );
}

function DraggableFreeTask({
  task,
  onTaskClick,
}: {
  task: ProjectTask;
  onTaskClick?: (task: ProjectTask) => void;
}) {
  const { attributes, listeners, setNodeRef, isDragging, isOver } = useTaskDragDrop(task.id);

  return (
    <div ref={setNodeRef} className={isDragging ? "opacity-20" : ""}>
      <FreeTaskCard
        task={task}
        onTaskClick={onTaskClick}
        isDragging={isDragging}
        isOver={isOver}
        dragHandleProps={{ ...attributes, ...listeners }}
      />
    </div>
  );
}

interface DeliverableListDnDProps {
  deliverables: ProjectDeliverable[];
  freeTasks: ProjectTask[];
  projectId: string;
  onRefresh: () => void;
  onTaskClick?: (task: ProjectTask) => void;
  renderStageCard: (deliverable: ProjectDeliverable, index: number) => React.ReactNode;
}

export function DeliverableListDnD({
  deliverables,
  freeTasks,
  projectId,
  onRefresh,
  onTaskClick,
  renderStageCard,
}: DeliverableListDnDProps) {
  const [activeTaskId, setActiveTaskId] = useState<string | null>(null);
  const [isMoving, setIsMoving] = useState(false);

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));

  const allTasks = useMemo(
    () => [
      ...deliverables.flatMap((deliverable) =>
        (deliverable.project_tasks || []).map((task) => ({
          ...task,
          _deliverableName: deliverable.name,
          _deliverableColor: deliverable.color,
        }))
      ),
      ...freeTasks.map((task) => ({
        ...task,
        _deliverableName: null as string | null,
        _deliverableColor: null as string | null,
      })),
    ],
    [deliverables, freeTasks]
  );

  const activeTask = activeTaskId
    ? allTasks.find((task) => `task_${task.id}` === activeTaskId)
    : null;

  const handleDragStart = useCallback((event: DragStartEvent) => {
    setActiveTaskId(event.active.id as string);
  }, []);

  const handleDragCancel = useCallback(() => {
    setActiveTaskId(null);
  }, []);

  const handleDragEnd = useCallback(
    async (event: DragEndEvent) => {
      setActiveTaskId(null);
      const { active, over } = event;

      if (!over || isMoving) return;

      const taskId = parseTaskDragId(active.id as string);
      const overId = over.id as string;

      let newDeliverableId: string | null = null;

      if (overId === FREE_TASKS_DROP_ID) {
        newDeliverableId = null;
      } else if (overId.startsWith("deliverable_")) {
        newDeliverableId = parseDeliverableDropId(overId);
      } else if (overId.startsWith("task_")) {
        const targetTaskId = parseTaskDragId(overId);
        const targetDeliverable = deliverables.find((deliverable) =>
          deliverable.project_tasks?.some((task) => task.id === targetTaskId)
        );

        newDeliverableId = targetDeliverable?.id || null;
        if (!targetDeliverable && freeTasks.some((task) => task.id === targetTaskId)) {
          newDeliverableId = null;
        }
      } else {
        return;
      }

      const currentDeliverable = deliverables.find((deliverable) =>
        deliverable.project_tasks?.some((task) => task.id === taskId)
      );
      const currentDeliverableId = currentDeliverable?.id || null;

      if (currentDeliverableId === newDeliverableId) return;

      setIsMoving(true);
      try {
        const { error } = await secureClient
          .from("project_tasks")
          .eq("id", taskId)
          .update({ deliverable_id: newDeliverableId });

        if (error) throw error;

        const targetName = newDeliverableId
          ? deliverables.find((deliverable) => deliverable.id === newDeliverableId)?.name || "deliverable"
          : "Free Tasks";

        toast.success(`Task moved to ${targetName}`);
        onRefresh();
      } catch (error) {
        console.error("Error moving task:", error);
        toast.error("Failed to move task");
      } finally {
        setIsMoving(false);
      }
    },
    [deliverables, freeTasks, isMoving, onRefresh, projectId]
  );

  const overlay = (
    <DragOverlay dropAnimation={{ duration: 200, easing: "ease-out" }} zIndex={9999}>
      {activeTask ? (
        <div className="pointer-events-none w-[300px] md:w-[340px]">
          <div className="rotate-1 rounded-lg border bg-card p-3 shadow-lg ring-2 ring-primary/30">
            <div className="flex items-center gap-2">
              <GripVertical className="h-3.5 w-3.5 text-muted-foreground" />
              <Brain className="h-4 w-4 text-primary" />
              <span className="text-sm font-medium">{activeTask.name}</span>
            </div>
            {activeTask._deliverableName && (
              <div className="mt-1 ml-5 flex items-center gap-1">
                <div
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: activeTask._deliverableColor || "hsl(var(--primary))" }}
                />
                <span className="text-[10px] text-muted-foreground">{activeTask._deliverableName}</span>
              </div>
            )}
          </div>
        </div>
      ) : null}
    </DragOverlay>
  );

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={(args) => {
        const pointerCollisions = pointerWithin(args);
        return pointerCollisions.length > 0 ? pointerCollisions : closestCorners(args);
      }}
      onDragStart={handleDragStart}
      onDragCancel={handleDragCancel}
      onDragEnd={handleDragEnd}
    >
      <div className="space-y-4">
        {deliverables.map((deliverable, index) => (
          <DroppableDeliverable key={deliverable.id} deliverableId={deliverable.id}>
            {renderStageCard(deliverable, index)}
          </DroppableDeliverable>
        ))}

        <FreeTasksDropZone freeTasks={freeTasks}>
          {freeTasks.map((task) => (
            <DraggableFreeTask key={task.id} task={task} onTaskClick={onTaskClick} />
          ))}
        </FreeTasksDropZone>
      </div>

      {typeof document !== "undefined" ? createPortal(overlay, document.body) : overlay}
    </DndContext>
  );
}
