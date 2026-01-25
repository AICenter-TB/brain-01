import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';
import { ArrowLeft, Plus, Loader2, MessageSquare, Sparkles, AlertCircle } from 'lucide-react';
import { useKanban, KanbanColumn, KanbanTask } from '@/hooks/useKanban';
import { useProjectOwnership } from '@/hooks/useProjectOwnership';
import { supabase } from '@/integrations/supabase/client';
import { entityApi } from '@/lib/secureClient';
import { useToast } from '@/hooks/use-toast';
import { Skeleton } from '@/components/ui/skeleton';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { PageBreadcrumb } from '@/components/PageBreadcrumb';
import { CreateColumnDialog } from '@/components/kanban/CreateColumnDialog';
import { CreateTaskDialog } from '@/components/kanban/CreateTaskDialog';
import { EditColumnDialog } from '@/components/kanban/EditColumnDialog';
import { DroppableColumn } from '@/components/kanban/DroppableColumn';
import { TaskDetailModal } from '@/components/kanban/TaskDetailModal';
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
import { GripVertical } from 'lucide-react';

export default function Kanban() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { isReadOnly } = useProjectOwnership(id);
  const { kanban, isLoading, moveTask, createColumn, updateColumn, deleteColumn, createTask, deleteTask, updateTask, refetch } = useKanban(id || '');
  const [projectName, setProjectName] = useState<string>('');
  
  const [selectedTask, setSelectedTask] = useState<KanbanTask | null>(null);
  const [showCreateColumn, setShowCreateColumn] = useState(false);
  const [showCreateTask, setShowCreateTask] = useState<string | null>(null);
  const [editingColumn, setEditingColumn] = useState<KanbanColumn | null>(null);
  const [deletingColumn, setDeletingColumn] = useState<KanbanColumn | null>(null);
  const [deletingTask, setDeletingTask] = useState<KanbanTask | null>(null);
  const [activeTask, setActiveTask] = useState<KanbanTask | null>(null);
  const [showCustomPrompt, setShowCustomPrompt] = useState(false);
  const [customPrompt, setCustomPrompt] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const { toast } = useToast();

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

  const generateKanban = async () => {
    if (!id) return;
    
    setIsGenerating(true);
    setShowCustomPrompt(false);

    try {
      const { data, error } = await supabase.functions.invoke('generate-kanban', {
        body: { 
          projectId: id,
          customPrompt: customPrompt || undefined
        }
      });

      if (error) throw error;

      if (!data || !data.columns) {
        throw new Error('Invalid response from AI');
      }

      // Delete existing columns and tasks
      if (kanban) {
        for (const column of kanban.columns) {
          await deleteColumn(column.id);
        }
      }

      // Create new columns and tasks based on AI response using secure API
      for (let i = 0; i < data.columns.length; i++) {
        const columnData = data.columns[i];
        
        const columnResponse = await entityApi.kanban.createColumn(kanban?.id || '', {
          title: columnData.title,
          color: columnData.color,
          position: i,
        });

        if (columnResponse.error) throw columnResponse.error;

        // Create tasks for this column
        if (columnData.tasks && columnResponse.data) {
          for (let j = 0; j < columnData.tasks.length; j++) {
            const taskData = columnData.tasks[j];
            await entityApi.kanban.createTask(columnResponse.data.id, {
              title: taskData.title,
              description: taskData.description,
              status: 'open',
              priority: taskData.priority,
              color: taskData.color,
              position: j,
            });
          }
        }
      }

      await refetch();
      
      toast({
        title: 'Success',
        description: 'Kanban regenerated successfully',
      });
    } catch (error) {
      console.error('Error generating kanban:', error);
      toast({
        title: 'Error',
        description: 'Failed to generate Kanban',
        variant: 'destructive',
      });
    } finally {
      setIsGenerating(false);
    }
  };


  if (isLoading) {
    return (
      <div className="min-h-full bg-background">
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
      <div className="min-h-full bg-background">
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
    <div className="min-h-full bg-background">
      <main className="container mx-auto px-4 py-8">
        <PageBreadcrumb
          items={[
            { label: "Projects", href: "/projects" },
            { label: projectName || "Project", href: `/projects/${id}` },
            { label: "Kanban" }
          ]}
        />

        {isReadOnly && (
          <Alert className="mb-6 border-amber-200 bg-amber-50">
            <AlertCircle className="h-4 w-4 text-amber-600" />
            <AlertDescription className="text-amber-800">
              Você está visualizando este Kanban no modo somente leitura. Você não pode criar, editar ou excluir colunas e tarefas.
            </AlertDescription>
          </Alert>
        )}

        <div className="mb-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="min-w-0 flex-1">
              <h1 className="text-3xl font-bold mb-2 truncate">{kanban.name}</h1>
              <p className="text-muted-foreground">
                Manage tasks and track progress visually
              </p>
            </div>
            <div className="flex gap-2 flex-shrink-0">
              <Button 
                variant="outline" 
                size="icon" 
                onClick={() => setShowCustomPrompt(!showCustomPrompt)}
                className={showCustomPrompt ? 'bg-primary text-primary-foreground' : ''}
                disabled={isReadOnly}
              >
                <MessageSquare className="h-4 w-4" />
              </Button>
              <Button onClick={generateKanban} disabled={isGenerating || isReadOnly}>
                {isGenerating ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    Generating...
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4 mr-2" />
                    Generate with AI
                  </>
                )}
              </Button>
              <Button onClick={() => setShowCreateColumn(true)} disabled={isReadOnly}>
                <Plus className="h-4 w-4 mr-2" />
                Add Column
              </Button>
            </div>
          </div>
        </div>

        {showCustomPrompt && (
          <Card className="mb-4">
            <CardContent className="pt-6">
              <div className="space-y-2">
                <label className="text-sm font-medium">
                  Instruções personalizadas para o Kanban
                </label>
                <Textarea
                  placeholder="Ex: Foque em tarefas de marketing, priorize entregas rápidas, adicione tarefas de risco..."
                  value={customPrompt}
                  onChange={(e) => setCustomPrompt(e.target.value)}
                  rows={3}
                  className="resize-none"
                />
                <p className="text-xs text-muted-foreground">
                  Digite instruções adicionais para personalizar a geração do Kanban
                </p>
              </div>
            </CardContent>
          </Card>
        )}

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
                onClickTask={setSelectedTask}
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

        <TaskDetailModal
          task={selectedTask}
          open={!!selectedTask}
          onOpenChange={(open) => !open && setSelectedTask(null)}
          onUpdateTask={updateTask}
          isReadOnly={isReadOnly}
        />
      </main>
    </div>
  );
}
