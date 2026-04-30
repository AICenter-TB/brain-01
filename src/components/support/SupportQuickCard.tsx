import type { LucideIcon } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

interface SupportQuickCardProps {
  icon: LucideIcon;
  title: string;
  description: string;
  ctaLabel: string;
  onAction: () => void;
  /** Visual tone for icon tile and CTA button. */
  accent?: 'critical' | 'primary';
}

/**
 * SUPPT03–SUPPT07 — Quick action card with large rounded icon tile and full-width CTA.
 * Mockup parity: 5 cards in a row, "Critical" uses coral accent, others use primary purple.
 */
export function SupportQuickCard({
  icon: Icon,
  title,
  description,
  ctaLabel,
  onAction,
  accent = 'primary',
}: SupportQuickCardProps) {
  const isCritical = accent === 'critical';

  return (
    <Card className="flex flex-col items-center text-center h-full p-6 rounded-2xl hover:shadow-lg hover:-translate-y-0.5 transition-all duration-200">
      <div
        className={cn(
          'h-14 w-14 rounded-2xl flex items-center justify-center mb-5',
          isCritical
            ? 'bg-destructive text-destructive-foreground'
            : 'bg-primary text-primary-foreground',
        )}
      >
        <Icon className="h-6 w-6" aria-hidden="true" />
      </div>
      <h3 className="text-base font-semibold text-foreground mb-2 leading-snug">
        {title}
      </h3>
      <p className="text-sm text-muted-foreground mb-5 flex-1 leading-relaxed">
        {description}
      </p>
      <Button
        className={cn(
          'w-full font-medium',
          isCritical
            ? 'bg-destructive hover:bg-destructive/90 text-destructive-foreground'
            : 'bg-primary hover:bg-primary/90 text-primary-foreground',
        )}
        onClick={onAction}
      >
        {ctaLabel}
      </Button>
    </Card>
  );
}
