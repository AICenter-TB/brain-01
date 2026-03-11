import React, { useState, useMemo, useCallback } from "react";
import {
  DndContext,
  DragOverlay,
  closestCorners,
  PointerSensor,
  useSensor,
  useSensors,
  useDroppable,
  useDraggable as useDndDraggable,
  type DragStartEvent,
  type DragEndEvent,
} from "@dnd-kit/core";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { toast } from "sonner";
import { secureClient } from "@/lib/secureClient";
import type { ProjectDeliverable, ProjectTask } from "@/hooks/useProjectDetails";
import {
  Clock, Loader2, CheckCircle2, Brain, Play, Eye, FileText, GripVertical
} from "lucide-react";

// ─── Column config ───
const COLUMNS = [
  { id: "pending", label: "Not Started", icon: <Clock className="h-4 w-4" />, color: "hsl(var(--muted-foreground))", bgClass: "bg-muted/40" },
  { id: "in_progress", label: "In Progress", icon: <Loader2 className="h-4 w-4 animate-spin" />, color: "hsl(var(--primary))", bgClass: "bg-primary/5" },
  { id: "completed", label: "Completed", icon: <CheckCircle2 className="h-4 w-4" />, color: "#22C55E", bgClass: "bg-green-50/50 dark:bg-green-950/20" },
] as const;

type ColumnId = typeof COLUMNS[number]["id"];

function mapStatusToColumn(status: string): ColumnId {
  if (status === "completed") return "completed";
  if (status === "in_progress" || status === "validating") return "in_progress";
  return "pending";
}

// ─── Droppable Column ───
function KanbanColumn({ id, children, label, icon, count, bgClass }: {
  id: string; children: React.ReactNode; label: string; icon: React.ReactNode; count: number; bgClass: string;
}) {
  const { setNodeRef, isOver } = useDroppable({ id });

  return (
    <div
      ref={setNodeRef}
      className={`flex flex-col rounded-xl border transition-all min-h-[300px] ${bgClass} ${
        isOver ? "border-primary ring-2 ring-primary/20" : "border-border"
      }`}
    >
      <div className="px-4 py-3 border-b border-border/60 flex items-center justify-between">
        <div className="flex items-center gap-2">
          {icon}
          <span className="text-sm font-semibold text-foreground">{label}</span>
        </div>
        <Badge variant="secondary" className="text-xs">{count}</Badge>
      </div>
      <div className="flex-1 p-3 space-y-2 overflow-y-auto max-h-[60vh]">
        {children}
      </div>
    </div>
  );
}

// ─── Task Card ───
function TaskCard({ task, deliverable, teamMembers, isDragging }: {
  task: ProjectTask; deliverable?: ProjectDeliverable; teamMembers: any[]; isDragging?: boolean;
}) {
  const assignee = task.assignee_id
    ? teamMembers.find(m => m.id === task.assignee_id || m.email === task.assignee_id)
    : null;

  const deliverableColor = deliverable?.color || "hsl(var(--primary))";

  return (
    <div
      className={`rounded-lg border bg-card p-3 space-y-2 transition-all cursor-grab active:cursor-grabbing ${
        isDragging ? "shadow-lg ring-2 ring-primary/30 opacity-90 rotate-1" : "shadow-sm hover:shadow-md"
      }`}
      style={{ borderLeftWidth: 3, borderLeftColor: deliverableColor }}
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <GripVertical className="h-3.5 w-3.5 text-muted-foreground/50 flex-shrink-0" />
          <span className="text-sm font-medium text-foreground truncate">{task.name}</span>
        </div>
        {task.is_plus && (
          <Badge variant="outline" className="text-[9px] px-1 py-0 border-primary/30 text-primary shrink-0">Plus</Badge>
        )}
      </div>

      {/* Description */}
      {task.description && (
        <p className="text-xs text-muted-foreground line-clamp-2 ml-5">{task.description}</p>
      )}

      {/* Footer */}
      <div className="flex items-center justify-between gap-2 ml-5">
        <div className="flex items-center gap-2">
          {deliverable && (
            <div className="flex items-center gap-1">
              <div className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: deliverableColor }} />
              <span className="text-[10px] text-muted-foreground truncate max-w-[100px]">{deliverable.name}</span>
            </div>
          )}
          {task.estimated_time && (
            <span className="text-[10px] text-muted-foreground flex items-center gap-0.5">
              <Clock className="h-2.5 w-2.5" /> {task.estimated_time}
            </span>
          )}
        </div>
        {assignee && (
          <Avatar className="h-5 w-5 border border-background">
            <AvatarImage src={assignee.foto_perfil} alt={assignee.nome} />
            <AvatarFallback className="text-[8px] bg-primary/10 text-primary">
              {assignee.nome?.split(" ").map((n: string) => n[0]).join("").slice(0, 2).toUpperCase()}
            </AvatarFallback>
          </Avatar>
        )}
      </div>
    </div>
  );
}

// ─── Main Component ───
interface TaskKanbanBoardProps {
  deliverables: ProjectDeliverable[];
  teamMembers: any[];
  onRefresh: () => void;
  canExecuteTasks?: boolean;
}

export function TaskKanbanBoard({ deliverables, teamMembers, onRefresh, canExecuteTasks = true }: TaskKanbanBoardProps) {
  const [activeTaskId, setActiveTaskId] = useState<string | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } })
  );

  // Flatten all tasks with deliverable reference
  const allTasks = useMemo(() => {
    return deliverables.flatMap(d =>
      (d.project_tasks || []).map(t => ({ ...t, _deliverable: d }))
    );
  }, [deliverables]);

  // Group by column
  const columns = useMemo(() => {
    const grouped: Record<ColumnId, typeof allTasks> = {
      pending: [],
      in_progress: [],
      completed: [],
    };
    allTasks.forEach(t => {
      const col = mapStatusToColumn(t.status);
      grouped[col].push(t);
    });
    return grouped;
  }, [allTasks]);

  const activeTask = activeTaskId ? allTasks.find(t => t.id === activeTaskId) : null;

  const handleDragStart = useCallback((event: DragStartEvent) => {
    setActiveTaskId(event.active.id as string);
  }, []);

  const handleDragEnd = useCallback(async (event: DragEndEvent) => {
    setActiveTaskId(null);
    if (!canExecuteTasks) {
      toast.error("You don't have permission to execute tasks");
      return;
    }
    const { active, over } = event;
    if (!over) return;

    const taskId = active.id as string;
    const targetColumn = over.id as string;

    // Validate target is a column
    if (!["pending", "in_progress", "completed"].includes(targetColumn)) return;

    const task = allTasks.find(t => t.id === taskId);
    if (!task) return;

    const currentColumn = mapStatusToColumn(task.status);
    if (currentColumn === targetColumn) return;

    // Map column to actual status
    const newStatus = targetColumn as string;

    setUpdatingId(taskId);
    try {
      const { error } = await secureClient
        .from("project_tasks")
        .eq("id", taskId)
        .update({ status: newStatus });

      if (error) throw error;

      toast.success(`Task moved to ${COLUMNS.find(c => c.id === targetColumn)?.label}`);
      onRefresh();
    } catch (err) {
      console.error("Error updating task status:", err);
      toast.error("Failed to update task status");
    } finally {
      setUpdatingId(null);
    }
  }, [allTasks, onRefresh]);

  if (allTasks.length === 0) {
    return (
      <div className="text-center py-12 text-muted-foreground border border-dashed rounded-xl">
        <Brain className="h-8 w-8 mx-auto mb-2 opacity-50" />
        <p className="text-sm">No tasks to display in kanban view.</p>
      </div>
    );
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCorners}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
    >
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {COLUMNS.map(col => (
          <KanbanColumn
            key={col.id}
            id={col.id}
            label={col.label}
            icon={col.icon}
            count={columns[col.id].length}
            bgClass={col.bgClass}
          >
            {columns[col.id].map(task => (
              <DraggableTaskCard
                key={task.id}
                task={task}
                deliverable={task._deliverable}
                teamMembers={teamMembers}
                isUpdating={updatingId === task.id}
              />
            ))}
            {columns[col.id].length === 0 && (
              <div className="text-center py-8 text-xs text-muted-foreground/60 italic">
                Drop tasks here
              </div>
            )}
          </KanbanColumn>
        ))}
      </div>

      <DragOverlay dropAnimation={{ duration: 200, easing: "ease-out" }}>
        {activeTask ? (
          <div className="w-[280px]">
            <TaskCard
              task={activeTask}
              deliverable={activeTask._deliverable}
              teamMembers={teamMembers}
              isDragging
            />
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}

// ─── Draggable wrapper ───
function DraggableTaskCard({ task, deliverable, teamMembers, isUpdating }: {
  task: ProjectTask; deliverable?: ProjectDeliverable; teamMembers: any[]; isUpdating: boolean;
}) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable(task.id);

  return (
    <div
      ref={setNodeRef}
      {...listeners}
      {...attributes}
      className={`relative ${isDragging ? "opacity-30" : ""} ${isUpdating ? "pointer-events-none opacity-60" : ""}`}
    >
      <TaskCard task={task} deliverable={deliverable} teamMembers={teamMembers} />
      {isUpdating && (
        <div className="absolute inset-0 flex items-center justify-center bg-background/50 rounded-lg">
          <Loader2 className="h-5 w-5 animate-spin text-primary" />
        </div>
      )}
    </div>
  );
}

// ─── useDraggable hook (inline) ───
function useDraggable(id: string) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDndDraggable({ id });
  return { attributes, listeners, setNodeRef, isDragging };
}
