import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { GripVertical, Trash2 } from 'lucide-react';
import { KanbanTask } from '@/hooks/useKanban';

const priorityColors = {
  high: 'bg-destructive text-destructive-foreground',
  medium: 'bg-warning text-warning-foreground',
  low: 'bg-muted text-muted-foreground',
};

interface SortableTaskProps {
  task: KanbanTask;
  onDelete: () => void;
  onClick: () => void;
}

export function SortableTask({ task, onDelete, onClick }: SortableTaskProps) {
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

  const handleClick = (e: React.MouseEvent) => {
    // Prevent opening modal when dragging
    if (!isDragging) {
      onClick();
    }
  };

  return (
    <Card
      ref={setNodeRef}
      style={style}
      className="p-4 hover:shadow-md transition-shadow w-full cursor-pointer"
      onClick={handleClick}
    >
      <div className="flex items-start gap-2 w-full overflow-hidden">
        <div 
          className="cursor-move shrink-0 mt-0.5"
          {...attributes}
          {...listeners}
        >
          <GripVertical className="h-4 w-4 text-muted-foreground" />
        </div>
        <div className="flex-1 min-w-0 overflow-hidden" style={{ borderLeft: `4px solid ${task.color}`, paddingLeft: '8px' }}>
          <div className="flex items-start justify-between gap-2 mb-2">
            <h4 className="font-medium text-sm line-clamp-2 flex-1 break-words">
              {task.title}
            </h4>
            <div className="flex items-center gap-1 shrink-0">
              <Badge
                variant="outline"
                className={`text-xs whitespace-nowrap ${
                  priorityColors[task.priority as keyof typeof priorityColors]
                }`}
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
            <span className="capitalize">{task.status.replace('_', ' ')}</span>
          </div>
        </div>
      </div>
    </Card>
  );
}
