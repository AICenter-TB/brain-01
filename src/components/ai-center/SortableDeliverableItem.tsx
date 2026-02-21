import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { cn } from "@/lib/utils";

interface SortableDeliverableItemProps {
  id: string;
  children: React.ReactNode;
  className?: string;
}

export function SortableDeliverableItem({ id, children, className }: SortableDeliverableItemProps) {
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
      className={cn(isDragging && "shadow-lg ring-2 ring-primary/20 rounded-xl", className)}
      {...attributes}
      {...listeners}
    >
      {children}
    </div>
  );
}
