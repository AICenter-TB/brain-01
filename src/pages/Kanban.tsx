import { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import Header from '@/components/Header';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { ArrowLeft, Plus, Pencil, Trash2, GripVertical } from 'lucide-react';
import { useKanban, KanbanColumn, KanbanTask } from '@/hooks/useKanban';
import { Skeleton } from '@/components/ui/skeleton';
import { CreateColumnDialog } from '@/components/kanban/CreateColumnDialog';
import { CreateTaskDialog } from '@/components/kanban/CreateTaskDialog';
import { EditColumnDialog } from '@/components/kanban/EditColumnDialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import {
  DndContext,
  DragEndEvent,
  DragOverlay,
  DragStartEvent,
  closestCorners,
  PointerSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';

const priorityColors = {
  high: 'bg-destructive text-destructive-foreground',
  medium: 'bg-warning text-warning-foreground',
  low: 'bg-muted text-muted-foreground',
};

interface SortableTaskProps {
  task: KanbanTask;
  onDelete: () => void;
}

function SortableTask({ task, onDelete }: SortableTaskProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: task.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  };

  return (
    <Card
      ref={setNodeRef}
      style={style}
      className="p-4 cursor-move hover:shadow-md transition-shadow w-full"
      {...attributes}
      {...listeners}
    >
      <div className="flex items-start gap-2 w-full overflow-hidden">
        <GripVertical className="h-4 w-4 text-muted-foreground shrink-0 mt-0.5" />
        <div className="flex-1 min-w-0 overflow-hidden" style={{ borderLeft: `4px solid ${task.color}`, paddingLeft: '8px' }}>
          <div className="flex items-start justify-between gap-2 mb-2">
            <h4 className="font-medium text-sm line-clamp-2 flex-1 break-words">
              {task.title}
            </h4>
            <div className="flex items-center gap-1 shrink-0">
              <Badge
                variant="outline"
                className={`text-xs whitespace-nowrap ${priorityColors[task.priority as keyof typeof priorityColors]}`}
              >
                {task.priority}
              </Badge>
              <Button
                variant="ghost"
                size="icon"
                className="h-6 w-6 text-destructive hover:text-destructive"
                onClick={(e) => {
                  e.stopPropagation();
                  onDelete();
                }}
              >
                <Trash2 className="h-3 w-3" />
              </Button>
            </div>
          </div>
          {task.description && (
            <p className="text-xs text-muted-foreground line-clamp-2 mb-2 break-words">
              {task.description}
            </p>
          )}
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span className="capitalize">{task.status}</span>
          </div>
        </div>
      </div>
    </Card>
  );
}

export default function Kanban() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { kanban, isLoading, moveTask, createColumn, updateColumn, deleteColumn, createTask, deleteTask } = useKanban(id || '');
  
  const [showCreateColumn, setShowCreateColumn] = useState(false);
  const [showCreateTask, setShowCreateTask] = useState<string | null>(null);
  const [editingColumn, setEditingColumn] = useState<KanbanColumn | null>(null);
  const [deletingColumn, setDeletingColumn] = useState<KanbanColumn | null>(null);
  const [deletingTask, setDeletingTask] = useState<KanbanTask | null>(null);
  const [activeTask, setActiveTask] = useState<KanbanTask | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 8,
      },
    })
  );

  const handleDragStart = (event: DragStartEvent) => {
    const task = kanban?.columns
      .flatMap((col) => col.tasks)
      .find((t) => t.id === event.active.id);
    if (task) {
      setActiveTask(task);
    }
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    setActiveTask(null);

    if (!over || active.id === over.id) return;

    const activeTask = kanban?.columns
      .flatMap((col) => col.tasks)
      .find((t) => t.id === active.id);

    if (!activeTask) return;

    // Find the column the task is being dropped into
    const overColumn = kanban?.columns.find(
      (col) =>
        col.id === over.id || col.tasks.some((t) => t.id === over.id)
    );

    if (!overColumn) return;

    const overTask = overColumn.tasks.find((t) => t.id === over.id);
    const newPosition = overTask ? overTask.position : overColumn.tasks.length;

    moveTask(activeTask.id, overColumn.id, newPosition);
  };

  const handleCreateTask = (task: { title: string; description?: string; priority: string; color: string }) => {
    if (showCreateTask) {
      createTask(showCreateTask, task);
      setShowCreateTask(null);
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background">
        <Header />
        <main className="container mx-auto px-4 py-8">
          <div className="mb-6">
            <Skeleton className="h-10 w-48 mb-4" />
            <Skeleton className="h-8 w-64" />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
            {[1, 2, 3, 4, 5].map((i) => (
              <Skeleton key={i} className="h-96" />
            ))}
          </div>
        </main>
      </div>
    );
  }

  if (!kanban) {
    return (
      <div className="min-h-screen bg-background">
        <Header />
        <main className="container mx-auto px-4 py-8">
          <div className="text-center">
            <p className="text-muted-foreground">No kanban board found</p>
            <Button onClick={() => navigate(`/projects/${id}`)} className="mt-4">
              <ArrowLeft className="mr-2 h-4 w-4" />
              Back to Project
            </Button>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main className="container mx-auto px-4 py-8">
        <div className="mb-6">
          <Button
            variant="ghost"
            onClick={() => navigate(`/projects/${id}`)}
            className="mb-4"
          >
            <ArrowLeft className="mr-2 h-4 w-4" />
            Back to Project
          </Button>
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-3xl font-bold mb-2">{kanban.name}</h1>
              <p className="text-muted-foreground">
                Manage tasks and track progress visually
              </p>
            </div>
            <Button onClick={() => setShowCreateColumn(true)}>
              <Plus className="h-4 w-4 mr-2" />
              Add Column
            </Button>
          </div>
        </div>

        <DndContext
          sensors={sensors}
          collisionDetection={closestCorners}
          onDragStart={handleDragStart}
          onDragEnd={handleDragEnd}
        >
          <div className="flex gap-4 overflow-x-auto pb-4">
            {kanban.columns.map((column) => (
              <Card
                key={column.id}
                className="flex flex-col w-[320px] max-w-[320px] min-h-[500px] border-t-4 shrink-0"
                style={{ borderTopColor: column.color }}
              >
                <div className="p-4 border-b">
                  <div className="flex items-center justify-between mb-2">
                    <h3 className="font-semibold text-lg">{column.title}</h3>
                    <div className="flex items-center gap-1">
                      <Badge variant="secondary">{column.tasks.length}</Badge>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7"
                        onClick={() => setEditingColumn(column)}
                      >
                        <Pencil className="h-3 w-3" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 text-destructive hover:text-destructive"
                        onClick={() => setDeletingColumn(column)}
                      >
                        <Trash2 className="h-3 w-3" />
                      </Button>
                    </div>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="w-full"
                    onClick={() => setShowCreateTask(column.id)}
                  >
                    <Plus className="h-4 w-4 mr-2" />
                    Add Task
                  </Button>
                </div>

                <SortableContext
                  items={column.tasks.map((t) => t.id)}
                  strategy={verticalListSortingStrategy}
                >
                  <div className="flex-1 p-4 space-y-3 overflow-y-auto overflow-x-hidden">
                    {column.tasks.map((task) => (
                      <SortableTask
                        key={task.id}
                        task={task}
                        onDelete={() => setDeletingTask(task)}
                      />
                    ))}
                    {column.tasks.length === 0 && (
                      <div className="text-center py-8 text-muted-foreground text-sm">
                        No tasks yet
                      </div>
                    )}
                  </div>
                </SortableContext>
              </Card>
            ))}
          </div>

          <DragOverlay>
            {activeTask ? (
              <Card className="p-4 cursor-move shadow-lg rotate-3">
                <div className="flex items-start gap-2">
                  <GripVertical className="h-4 w-4 text-muted-foreground shrink-0 mt-0.5" />
                  <div className="flex-1" style={{ borderLeft: `4px solid ${activeTask.color}`, paddingLeft: '8px' }}>
                    <h4 className="font-medium text-sm">{activeTask.title}</h4>
                  </div>
                </div>
              </Card>
            ) : null}
          </DragOverlay>
        </DndContext>

        <CreateColumnDialog
          open={showCreateColumn}
          onOpenChange={setShowCreateColumn}
          onCreateColumn={createColumn}
        />

        <CreateTaskDialog
          open={!!showCreateTask}
          onOpenChange={() => setShowCreateTask(null)}
          onCreateTask={handleCreateTask}
        />

        <EditColumnDialog
          column={editingColumn}
          onOpenChange={() => setEditingColumn(null)}
          onUpdateColumn={updateColumn}
        />

        <AlertDialog open={!!deletingColumn} onOpenChange={() => setDeletingColumn(null)}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete Column?</AlertDialogTitle>
              <AlertDialogDescription>
                This will permanently delete "{deletingColumn?.title}" and all its tasks. This action cannot be undone.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction
                onClick={() => {
                  if (deletingColumn) {
                    deleteColumn(deletingColumn.id);
                    setDeletingColumn(null);
                  }
                }}
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              >
                Delete
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        <AlertDialog open={!!deletingTask} onOpenChange={() => setDeletingTask(null)}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete Task?</AlertDialogTitle>
              <AlertDialogDescription>
                This will permanently delete "{deletingTask?.title}". This action cannot be undone.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction
                onClick={() => {
                  if (deletingTask) {
                    deleteTask(deletingTask.id);
                    setDeletingTask(null);
                  }
                }}
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              >
                Delete
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </main>
    </div>
  );
}
