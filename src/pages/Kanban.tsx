import { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import Header from '@/components/Header';
import { Button } from '@/components/ui/button';
import { ArrowLeft, Plus } from 'lucide-react';
import { useKanban, KanbanColumn, KanbanTask } from '@/hooks/useKanban';
import { Skeleton } from '@/components/ui/skeleton';
import { CreateColumnDialog } from '@/components/kanban/CreateColumnDialog';
import { CreateTaskDialog } from '@/components/kanban/CreateTaskDialog';
import { EditColumnDialog } from '@/components/kanban/EditColumnDialog';
import { DroppableColumn } from '@/components/kanban/DroppableColumn';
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
  DragOverEvent,
  DragOverlay,
  DragStartEvent,
  closestCorners,
  PointerSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import { Card } from '@/components/ui/card';
import { GripVertical } from 'lucide-react';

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

  const handleDragOver = (event: DragOverEvent) => {
    const { active, over } = event;
    if (!over) return;

    const activeId = active.id;
    const overId = over.id;

    if (activeId === overId) return;

    const activeColumn = kanban?.columns.find((col) =>
      col.tasks.some((task) => task.id === activeId)
    );
    const overColumn = kanban?.columns.find(
      (col) => col.id === overId || col.tasks.some((task) => task.id === overId)
    );

    if (!activeColumn || !overColumn) return;
    if (activeColumn.id === overColumn.id) return;

    // Move task between columns visually
    const activeTask = activeColumn.tasks.find((t) => t.id === activeId);
    if (!activeTask) return;

    moveTask(activeTask.id, overColumn.id, overColumn.tasks.length);
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    setActiveTask(null);

    if (!over || active.id === over.id) {
      return;
    }

    const activeTask = kanban?.columns
      .flatMap((col) => col.tasks)
      .find((t) => t.id === active.id);

    if (!activeTask) {
      return;
    }

    // Find which column contains the active task
    const activeColumn = kanban?.columns.find((col) =>
      col.tasks.some((t) => t.id === active.id)
    );

    // Check if dropped on a column or a task
    const overColumn = kanban?.columns.find((col) => col.id === over.id);
    const overTask = kanban?.columns
      .flatMap((col) => col.tasks)
      .find((t) => t.id === over.id);

    let targetColumn: KanbanColumn | undefined;
    let targetPosition = 0;

    if (overColumn) {
      // Dropped on a column
      targetColumn = overColumn;
      targetPosition = overColumn.tasks.length;
    } else if (overTask) {
      // Dropped on a task
      targetColumn = kanban?.columns.find((col) =>
        col.tasks.some((t) => t.id === overTask.id)
      );
      
      if (targetColumn) {
        // If in same column, calculate new position considering the task being moved
        if (activeColumn?.id === targetColumn.id) {
          const oldIndex = targetColumn.tasks.findIndex((t) => t.id === active.id);
          const newIndex = targetColumn.tasks.findIndex((t) => t.id === over.id);
          
          if (oldIndex !== -1 && newIndex !== -1 && oldIndex !== newIndex) {
            targetPosition = newIndex;
          } else {
            return; // Same position, do nothing
          }
        } else {
          // Different column
          targetPosition = targetColumn.tasks.findIndex((t) => t.id === overTask.id);
        }
      }
    }

    if (targetColumn) {
      moveTask(activeTask.id, targetColumn.id, targetPosition);
    }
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
          onDragOver={handleDragOver}
          onDragEnd={handleDragEnd}
        >
          <div className="flex gap-4 overflow-x-auto pb-4">
            {kanban.columns.map((column) => (
              <DroppableColumn
                key={column.id}
                column={column}
                onAddTask={() => setShowCreateTask(column.id)}
                onEditColumn={() => setEditingColumn(column)}
                onDeleteColumn={() => setDeletingColumn(column)}
                onDeleteTask={setDeletingTask}
              />
            ))}
          </div>

          <DragOverlay>
            {activeTask ? (
              <Card className="p-4 cursor-move shadow-lg rotate-3 w-[288px]">
                <div className="flex items-start gap-2">
                  <GripVertical className="h-4 w-4 text-muted-foreground shrink-0 mt-0.5" />
                  <div
                    className="flex-1"
                    style={{ borderLeft: `4px solid ${activeTask.color}`, paddingLeft: '8px' }}
                  >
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
