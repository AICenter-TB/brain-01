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
        "group/task flex flex-col rounded-xl px-3 py-4 border transition-all min-w-[140px] max-w-[160px] min-h-[120px]",
        isPlus
          ? "bg-amber-500/5 border-amber-500/20 dark:bg-amber-500/10"
          : "bg-background hover:shadow-card-hover",
        isDragging && "shadow-lg ring-2 ring-primary/20"
      )}
    >
      <div
        className="cursor-grab active:cursor-grabbing self-end p-0.5 rounded hover:bg-muted/50 transition-colors shrink-0 mb-2"
        {...attributes}
        {...listeners}
      >
        <GripVertical className="w-3.5 h-3.5 text-muted-foreground" />
      </div>
      <div className="flex flex-col gap-2 min-w-0 flex-1">
        {children}
      </div>
    </div>
  );
}
