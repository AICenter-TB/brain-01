import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical } from "lucide-react";
import { cn } from "@/lib/utils";

interface SortableStageItemProps {
  id: string;
  children: React.ReactNode;
}

export function SortableStageItem({ id, children }: SortableStageItemProps) {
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
    <div ref={setNodeRef} style={style} className="relative">
      {/* Drag handle - positioned absolutely so it doesn't break the layout */}
      <div
        className={cn(
          "absolute left-0 top-4 z-10 cursor-grab active:cursor-grabbing p-1 rounded hover:bg-muted/50 transition-colors",
          isDragging && "cursor-grabbing"
        )}
        {...attributes}
        {...listeners}
      >
        <GripVertical className="w-4 h-4 text-muted-foreground" />
      </div>
      {children}
    </div>
  );
}
