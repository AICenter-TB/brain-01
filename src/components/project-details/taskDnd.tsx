import React, { useCallback } from "react";
import { useDraggable, useDroppable } from "@dnd-kit/core";
import { GripVertical } from "lucide-react";

export const FREE_TASKS_DROP_ID = "free_tasks";

export const getTaskDragId = (taskId: string) => `task_${taskId}`;
export const getDeliverableDropId = (deliverableId: string) => `deliverable_${deliverableId}`;
export const parseTaskDragId = (dragId: string) => dragId.replace("task_", "");
export const parseDeliverableDropId = (dropId: string) => dropId.replace("deliverable_", "");

export function useTaskDragDrop(taskId: string) {
  const dragId = getTaskDragId(taskId);
  const {
    attributes,
    listeners,
    setNodeRef: setDraggableRef,
    isDragging,
  } = useDraggable({ id: dragId });
  const { setNodeRef: setDroppableRef, isOver } = useDroppable({ id: dragId });

  const setNodeRef = useCallback(
    (node: HTMLElement | null) => {
      setDraggableRef(node);
      setDroppableRef(node);
    },
    [setDraggableRef, setDroppableRef]
  );

  return {
    dragId,
    attributes,
    listeners,
    setNodeRef,
    isDragging,
    isOver,
  };
}

export function DraggableTaskWrapper({
  taskId,
  children,
}: {
  taskId: string;
  children: React.ReactNode;
}) {
  const { attributes, listeners, setNodeRef, isDragging, isOver } = useTaskDragDrop(taskId);

  return (
    <div
      ref={setNodeRef}
      className={`relative rounded-xl transition-all ${
        isDragging ? "opacity-30" : ""
      } ${isOver ? "ring-2 ring-primary/30 bg-primary/5" : ""}`}
    >
      <div
        className="absolute left-1 top-1/2 z-10 -translate-y-1/2 rounded-md p-1 text-muted-foreground transition-colors cursor-grab active:cursor-grabbing hover:bg-muted/60 touch-none select-none"
        {...attributes}
        {...listeners}
      >
        <GripVertical className="h-3.5 w-3.5" />
      </div>
      <div className="pl-6">{children}</div>
    </div>
  );
}
