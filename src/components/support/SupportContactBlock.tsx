import { useState } from 'react';
import { MessageSquare, CalendarClock, X, LifeBuoy } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

interface SupportContactBlockProps {
  onChat: () => void;
  onSchedule: () => void;
}

/**
 * SUPPT09–SUPPT11 — Floating "Quick Contact with the IA Center" panel
 * anchored at the bottom-right of the page (mockup parity).
 * Collapsible to keep the screen clean.
 */
export function SupportContactBlock({ onChat, onSchedule }: SupportContactBlockProps) {
  const [open, setOpen] = useState(true);

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={cn(
          'fixed bottom-6 right-6 z-40 h-14 w-14 rounded-full',
          'bg-primary text-primary-foreground shadow-lg',
          'flex items-center justify-center hover:scale-105 transition-transform',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        )}
        aria-label="Open quick contact"
      >
        <LifeBuoy className="h-6 w-6" />
      </button>
    );
  }

  return (
    <aside
      className={cn(
        'fixed bottom-6 right-6 z-40 w-[320px] max-w-[calc(100vw-3rem)]',
        'rounded-2xl border border-border bg-card/95 backdrop-blur-md',
        'shadow-xl p-5 space-y-4',
      )}
      aria-label="Quick Contact with the IA Center"
    >
      <div className="flex items-start justify-between gap-3">
        <h3 className="text-base font-semibold text-foreground leading-tight">
          Quick Contact with the IA Center
        </h3>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="text-muted-foreground hover:text-foreground transition-colors"
          aria-label="Close quick contact"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      <div className="border-t border-border" />
      <div className="space-y-2">
        <Button onClick={onChat} className="w-full justify-center gap-2 h-11">
          <MessageSquare className="h-4 w-4" />
          Chat with Support
        </Button>
        <Button
          variant="secondary"
          onClick={onSchedule}
          className="w-full justify-center gap-2 h-11"
        >
          <CalendarClock className="h-4 w-4" />
          Schedule Service
        </Button>
      </div>
    </aside>
  );
}
