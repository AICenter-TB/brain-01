import { LucideIcon } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';

interface FAQCategoryCardProps {
  icon: LucideIcon;
  title: string;
  description: string;
  active?: boolean;
  onClick: () => void;
}

/**
 * FAQ03–FAQ06 — Clickable category card.
 * Acts as a toggle filter for the General Questions accordion.
 */
export function FAQCategoryCard({
  icon: Icon,
  title,
  description,
  active = false,
  onClick,
}: FAQCategoryCardProps) {
  return (
    <Card
      role="button"
      tabIndex={0}
      onClick={onClick}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onClick();
        }
      }}
      className={cn(
        'group relative flex flex-col gap-3 p-6 cursor-pointer transition-all duration-200',
        'hover:shadow-lg hover:-translate-y-0.5 hover:border-primary/50',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        active && 'border-primary bg-primary/5 shadow-md',
      )}
      aria-pressed={active}
    >
      <div
        className={cn(
          'flex h-11 w-11 items-center justify-center rounded-lg transition-colors',
          active
            ? 'bg-primary text-primary-foreground'
            : 'bg-primary/10 text-primary group-hover:bg-primary/15',
        )}
      >
        <Icon className="h-5 w-5" aria-hidden="true" />
      </div>
      <div className="space-y-1">
        <h3 className="font-semibold text-foreground leading-tight">{title}</h3>
        <p className="text-sm text-muted-foreground leading-relaxed">{description}</p>
      </div>
    </Card>
  );
}
