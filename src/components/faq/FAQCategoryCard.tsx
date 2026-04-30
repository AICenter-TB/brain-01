import { LucideIcon } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';

interface FAQCategoryCardProps {
  icon: LucideIcon;
  title: string;
  description: string;
  /** Visual tone for the icon tile. */
  tone?: 'primary' | 'danger';
  active?: boolean;
  onClick: () => void;
}

/**
 * FAQ03–FAQ06 — Clickable category card.
 * Mockup parity: large rounded icon tile on top, title + description below.
 * Support card uses the "danger" tone (coral/red) per the design reference.
 */
export function FAQCategoryCard({
  icon: Icon,
  title,
  description,
  tone = 'primary',
  active = false,
  onClick,
}: FAQCategoryCardProps) {
  const toneClasses =
    tone === 'danger'
      ? 'bg-destructive text-destructive-foreground'
      : 'bg-primary/10 text-primary';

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
        'group relative flex flex-col gap-5 p-6 cursor-pointer transition-all duration-200 rounded-2xl',
        'hover:shadow-lg hover:-translate-y-0.5 hover:border-primary/40',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        active && 'border-primary/60 shadow-md',
      )}
      aria-pressed={active}
    >
      <div
        className={cn(
          'flex h-14 w-14 items-center justify-center rounded-2xl transition-transform group-hover:scale-105',
          toneClasses,
        )}
      >
        <Icon className="h-6 w-6" aria-hidden="true" />
      </div>
      <div className="space-y-1.5">
        <h3 className="font-semibold text-foreground leading-snug">{title}</h3>
        <p className="text-sm text-muted-foreground leading-relaxed">{description}</p>
      </div>
    </Card>
  );
}
