import { useDroppable } from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Plus, Pencil, Trash2 } from 'lucide-react';
import { KanbanColumn, KanbanTask } from '@/hooks/useKanban';
import { SortableTask } from './SortableTask';

interface DroppableColumnProps {
  column: KanbanColumn;
  onAddTask: () => void;
  onEditColumn: () => void;
  onDeleteColumn: () => void;
  onDeleteTask: (task: KanbanTask) => void;
  onClickTask: (task: KanbanTask) => void;
}

export function DroppableColumn({
  column,
  onAddTask,
  onEditColumn,
  onDeleteColumn,
  onDeleteTask,
  onClickTask,
}: DroppableColumnProps) {
  const { setNodeRef, isOver } = useDroppable({
    id: column.id,
  });

  return (
    <Card
      ref={setNodeRef}
      className={`flex flex-col w-[280px] max-w-[280px] min-h-[500px] border-t-4 shrink-0 transition-colors ${
        isOver ? 'bg-muted/50' : ''
      }`}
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
              onClick={onEditColumn}
            >
              <Pencil className="h-3 w-3" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7 text-destructive hover:text-destructive"
              onClick={onDeleteColumn}
            >
              <Trash2 className="h-3 w-3" />
            </Button>
          </div>
        </div>
        <Button variant="ghost" size="sm" className="w-full" onClick={onAddTask}>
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
              onDelete={() => onDeleteTask(task)}
              onClick={() => onClickTask(task)}
            />
          ))}
          {column.tasks.length === 0 && (
            <div className="text-center py-8 text-muted-foreground text-sm">
              Drop tasks here
            </div>
          )}
        </div>
      </SortableContext>
    </Card>
  );
}
