import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical } from "lucide-react";
import { cn } from "@/lib/utils";

interface SortableAgentItemProps {
  id: string;
  children: React.ReactNode;
  isPlus?: boolean;
}

export function SortableAgentItem({ id, children, isPlus }: SortableAgentItemProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
    zIndex: isDragging ? 10 : undefined,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cn(
        "flex items-center justify-between rounded-lg px-3 py-2.5 border transition-colors",
        isPlus
          ? "bg-amber-500/5 border-amber-500/20 dark:bg-amber-500/10"
          : "bg-background",
        isDragging && "shadow-lg ring-2 ring-primary/20"
      )}
    >
      <div className="flex items-center gap-1 min-w-0 flex-1">
        <div
          className="cursor-grab active:cursor-grabbing p-0.5 rounded hover:bg-muted/50 transition-colors shrink-0"
          {...attributes}
          {...listeners}
        >
          <GripVertical className="w-3.5 h-3.5 text-muted-foreground" />
        </div>
        {children}
      </div>
    </div>
  );
}
