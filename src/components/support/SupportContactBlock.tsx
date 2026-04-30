import { MessageSquare, CalendarClock } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';

interface SupportContactBlockProps {
  onChat: () => void;
  onSchedule: () => void;
}

/**
 * SUPPT09–SUPPT11 — Quick Contact with the IA Center.
 */
export function SupportContactBlock({ onChat, onSchedule }: SupportContactBlockProps) {
  return (
    <Card className="p-6 md:p-8 bg-gradient-to-br from-primary/5 via-background to-background border-primary/20">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-6">
        <div className="space-y-1">
          <h3 className="text-lg font-semibold text-foreground">
            Quick Contact with the IA Center
          </h3>
          <p className="text-sm text-muted-foreground">
            Talk directly to our team or schedule a session whenever you need a hand.
          </p>
        </div>
        <div className="flex flex-col sm:flex-row gap-2">
          <Button onClick={onChat} className="gap-2">
            <MessageSquare className="h-4 w-4" />
            Chat with Support
          </Button>
          <Button variant="outline" onClick={onSchedule} className="gap-2">
            <CalendarClock className="h-4 w-4" />
            Schedule Service
          </Button>
        </div>
      </div>
    </Card>
  );
}
