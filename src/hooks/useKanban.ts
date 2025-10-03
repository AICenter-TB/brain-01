import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';

export interface KanbanTask {
  id: string;
  column_id: string;
  title: string;
  description: string | null;
  status: string;
  priority: string;
  color: string;
  position: number;
  created_at: string;
}

export interface KanbanColumn {
  id: string;
  kanban_id: string;
  title: string;
  position: number;
  color: string;
  tasks: KanbanTask[];
}

export interface Kanban {
  id: string;
  project_id: string;
  name: string;
  created_at: string;
  columns: KanbanColumn[];
}

const COLUMN_COLORS = ['#6366f1', '#8b5cf6', '#06b6d4', '#10b981', '#f59e0b'];

export function useKanban(projectId: string) {
  const [kanban, setKanban] = useState<Kanban | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const { toast } = useToast();

  const fetchKanban = async () => {
    try {
      setIsLoading(true);

      // Check if kanban exists for this project
      const { data: existingKanban, error: kanbanError } = await supabase
        .from('kanban')
        .select('*')
        .eq('project_id', projectId)
        .single();

      let kanbanId: string;

      if (kanbanError && kanbanError.code !== 'PGRST116') {
        throw kanbanError;
      }

      if (!existingKanban) {
        // Get project details
        const { data: project } = await supabase
          .from('projects')
          .select('nome')
          .eq('id', projectId)
          .single();

        // Create kanban
        const { data: newKanban, error: createError } = await supabase
          .from('kanban')
          .insert({
            project_id: projectId,
            name: `Kanban - ${project?.nome || 'Project'}`,
          })
          .select()
          .single();

        if (createError) throw createError;
        kanbanId = newKanban.id;

        // Create default columns
        const defaultColumns = [
          { title: 'Backlog', position: 0, color: COLUMN_COLORS[0] },
          { title: 'A Fazer', position: 1, color: COLUMN_COLORS[1] },
          { title: 'Em Progresso', position: 2, color: COLUMN_COLORS[2] },
          { title: 'Revisão', position: 3, color: COLUMN_COLORS[3] },
          { title: 'Concluído', position: 4, color: COLUMN_COLORS[4] },
        ];

        const { data: columns, error: columnsError } = await supabase
          .from('kanban_columns')
          .insert(
            defaultColumns.map((col) => ({
              kanban_id: kanbanId,
              ...col,
            }))
          )
          .select();

        if (columnsError) throw columnsError;

        // Get project stages to create tasks
        const { data: stages } = await supabase
          .from('project_stages')
          .select('*')
          .eq('project_id', projectId)
          .order('ordem');

        if (stages && stages.length > 0 && columns) {
          const tasks = stages.map((stage, index) => ({
            column_id: columns[1].id, // "A Fazer" column
            title: stage.nome,
            description: stage.descricao,
            status: 'open',
            priority: index === 0 ? 'high' : 'medium',
            color: COLUMN_COLORS[index % COLUMN_COLORS.length],
            position: index,
          }));

          await supabase.from('kanban_tasks').insert(tasks);
        }
      } else {
        kanbanId = existingKanban.id;
      }

      // Fetch complete kanban with columns and tasks
      const { data: columnsData, error: columnsError } = await supabase
        .from('kanban_columns')
        .select('*')
        .eq('kanban_id', kanbanId)
        .order('position');

      if (columnsError) throw columnsError;

      const columnsWithTasks = await Promise.all(
        (columnsData || []).map(async (column) => {
          const { data: tasks } = await supabase
            .from('kanban_tasks')
            .select('*')
            .eq('column_id', column.id)
            .order('position');

          return {
            ...column,
            tasks: tasks || [],
          };
        })
      );

      const { data: kanbanData } = await supabase
        .from('kanban')
        .select('*')
        .eq('id', kanbanId)
        .single();

      setKanban({
        ...kanbanData,
        columns: columnsWithTasks,
      });
    } catch (error) {
      console.error('Error fetching kanban:', error);
      toast({
        title: 'Error',
        description: 'Failed to load Kanban board',
        variant: 'destructive',
      });
    } finally {
      setIsLoading(false);
    }
  };

  const moveTask = async (taskId: string, newColumnId: string, newPosition: number) => {
    if (!kanban) return;

    // Find source and target columns
    const sourceColumn = kanban.columns.find((col) =>
      col.tasks.some((t) => t.id === taskId)
    );
    const targetColumn = kanban.columns.find((col) => col.id === newColumnId);
    
    if (!sourceColumn || !targetColumn) return;

    const task = sourceColumn.tasks.find((t) => t.id === taskId);
    if (!task) return;

    // Optimistic update
    const updatedColumns = kanban.columns.map((col) => {
      if (col.id === sourceColumn.id && col.id === targetColumn.id) {
        // Same column - reorder
        const tasksWithoutMoved = col.tasks.filter((t) => t.id !== taskId);
        tasksWithoutMoved.splice(newPosition, 0, { ...task, position: newPosition });
        
        // Update positions for all tasks in column
        return {
          ...col,
          tasks: tasksWithoutMoved.map((t, index) => ({ ...t, position: index })),
        };
      } else if (col.id === sourceColumn.id) {
        // Remove from source
        return {
          ...col,
          tasks: col.tasks.filter((t) => t.id !== taskId).map((t, index) => ({ ...t, position: index })),
        };
      } else if (col.id === targetColumn.id) {
        // Add to target
        const newTasks = [...col.tasks];
        newTasks.splice(newPosition, 0, { ...task, column_id: newColumnId, position: newPosition });
        return {
          ...col,
          tasks: newTasks.map((t, index) => ({ ...t, position: index })),
        };
      }
      return col;
    });

    setKanban({ ...kanban, columns: updatedColumns });

    try {
      // Update the moved task
      const { error } = await supabase
        .from('kanban_tasks')
        .update({
          column_id: newColumnId,
          position: newPosition,
        })
        .eq('id', taskId);

      if (error) throw error;

      // Update positions for all tasks in the affected columns
      const tasksToUpdate = updatedColumns
        .filter((col) => col.id === sourceColumn.id || col.id === targetColumn.id)
        .flatMap((col) => col.tasks);

      for (const taskToUpdate of tasksToUpdate) {
        if (taskToUpdate.id !== taskId) {
          await supabase
            .from('kanban_tasks')
            .update({ position: taskToUpdate.position })
            .eq('id', taskToUpdate.id);
        }
      }
    } catch (error) {
      console.error('Error moving task:', error);
      toast({
        title: 'Error',
        description: 'Failed to move task',
        variant: 'destructive',
      });
      fetchKanban();
    }
  };

  const updateTask = async (taskId: string, updates: Partial<KanbanTask>) => {
    if (!kanban) return;

    // Optimistic update
    const updatedColumns = kanban.columns.map(col => ({
      ...col,
      tasks: col.tasks.map(t => t.id === taskId ? { ...t, ...updates } : t)
    }));

    setKanban({ ...kanban, columns: updatedColumns });

    try {
      const { error } = await supabase
        .from('kanban_tasks')
        .update(updates)
        .eq('id', taskId);

      if (error) throw error;
    } catch (error) {
      console.error('Error moving task:', error);
      toast({
        title: 'Error',
        description: 'Failed to move task',
        variant: 'destructive',
      });
    }
  };


  const createColumn = async (title: string, color: string) => {
    if (!kanban) return;
    
    try {
      const position = kanban.columns.length;
      const { error } = await supabase
        .from('kanban_columns')
        .insert({
          kanban_id: kanban.id,
          title,
          color,
          position,
        });

      if (error) throw error;

      toast({
        title: 'Success',
        description: 'Column created successfully',
      });
      
      await fetchKanban();
    } catch (error) {
      console.error('Error creating column:', error);
      toast({
        title: 'Error',
        description: 'Failed to create column',
        variant: 'destructive',
      });
    }
  };

  const updateColumn = async (columnId: string, updates: { title?: string; color?: string }) => {
    if (!kanban) return;

    // Optimistic update
    const updatedColumns = kanban.columns.map(col => 
      col.id === columnId ? { ...col, ...updates } : col
    );
    setKanban({ ...kanban, columns: updatedColumns });

    try {
      const { error } = await supabase
        .from('kanban_columns')
        .update(updates)
        .eq('id', columnId);

      if (error) throw error;

      toast({
        title: 'Success',
        description: 'Column updated successfully',
      });
    } catch (error) {
      console.error('Error updating column:', error);
      toast({
        title: 'Error',
        description: 'Failed to update column',
        variant: 'destructive',
      });
      fetchKanban();
    }
  };

  const deleteColumn = async (columnId: string) => {
    if (!kanban) return;
    // Optimistic update
    const updatedColumns = kanban.columns.filter(col => col.id !== columnId);
    setKanban({ ...kanban, columns: updatedColumns });

    try {
      const { error } = await supabase
        .from('kanban_columns')
        .delete()
        .eq('id', columnId);

      if (error) throw error;

      toast({
        title: 'Success',
        description: 'Column deleted successfully',
      });
    } catch (error) {
      console.error('Error deleting column:', error);
      toast({
        title: 'Error',
        description: 'Failed to delete column',
        variant: 'destructive',
      });
      fetchKanban();
    }
  };

  const createTask = async (columnId: string, task: { title: string; description?: string; priority: string; color: string }) => {
    try {
      const column = kanban?.columns.find(c => c.id === columnId);
      const position = column?.tasks.length || 0;

      const { error } = await supabase
        .from('kanban_tasks')
        .insert({
          column_id: columnId,
          title: task.title,
          description: task.description,
          status: 'open',
          priority: task.priority,
          color: task.color,
          position,
        });

      if (error) throw error;

      toast({
        title: 'Success',
        description: 'Task created successfully',
      });
      
      await fetchKanban();
    } catch (error) {
      console.error('Error creating task:', error);
      toast({
        title: 'Error',
        description: 'Failed to create task',
        variant: 'destructive',
      });
    }
  };

  const deleteTask = async (taskId: string) => {
    if (!kanban) return;

    // Optimistic update
    const updatedColumns = kanban.columns.map(col => ({
      ...col,
      tasks: col.tasks.filter(t => t.id !== taskId)
    }));
    setKanban({ ...kanban, columns: updatedColumns });

    try {
      const { error } = await supabase
        .from('kanban_tasks')
        .delete()
        .eq('id', taskId);

      if (error) throw error;

      toast({
        title: 'Success',
        description: 'Task deleted successfully',
      });
    } catch (error) {
      console.error('Error deleting task:', error);
      toast({
        title: 'Error',
        description: 'Failed to delete task',
        variant: 'destructive',
      });
      fetchKanban();
    }
  };


  useEffect(() => {
    if (projectId) {
      fetchKanban();
    }
  }, [projectId]);

  return {
    kanban,
    isLoading,
    refetch: fetchKanban,
    moveTask,
    updateTask,
    createColumn,
    updateColumn,
    deleteColumn,
    createTask,
    deleteTask,
  };
}
