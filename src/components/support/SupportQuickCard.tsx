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
  accent?: 'destructive' | 'warning' | 'primary' | 'muted';
}

const accentMap: Record<NonNullable<SupportQuickCardProps['accent']>, string> = {
  destructive: 'bg-destructive/10 text-destructive',
  warning: 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
  primary: 'bg-primary/10 text-primary',
  muted: 'bg-muted text-muted-foreground',
};

export function SupportQuickCard({
  icon: Icon,
  title,
  description,
  ctaLabel,
  onAction,
  accent = 'primary',
}: SupportQuickCardProps) {
  return (
    <Card className="flex flex-col h-full p-6 hover:shadow-md transition-shadow">
      <div
        className={cn(
          'h-10 w-10 rounded-lg flex items-center justify-center mb-4',
          accentMap[accent],
        )}
      >
        <Icon className="h-5 w-5" />
      </div>
      <h3 className="text-base font-semibold text-foreground mb-1">{title}</h3>
      <p className="text-sm text-muted-foreground mb-4 flex-1">{description}</p>
      <Button
        variant={accent === 'destructive' ? 'destructive' : 'outline'}
        className="w-full"
        onClick={onAction}
      >
        {ctaLabel}
      </Button>
    </Card>
  );
}
