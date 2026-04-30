import { useMemo, useState } from 'react';
import { format } from 'date-fns';
import { CalendarClock, CheckCircle2, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import { useSecureAuth } from '@/hooks/useSecureAuth';
import { useCreateSupportTicket } from '@/hooks/useSupportTickets';
import { useUserProfile } from '@/hooks/useUserProfile';

interface ScheduleServiceDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/**
 * SUPPT11 — Schedule Service modal.
 * Lets the user pick a date and an available time slot to request
 * a meeting with the IA Center. The request is persisted as a
 * support ticket of type "ai_agent_request" so the team is notified.
 */
const TIME_SLOTS = [
  '09:00', '09:30', '10:00', '10:30', '11:00', '11:30',
  '14:00', '14:30', '15:00', '15:30', '16:00', '16:30', '17:00',
];

export function ScheduleServiceDialog({ open, onOpenChange }: ScheduleServiceDialogProps) {
  const { user } = useSecureAuth();
  const { profile } = useUserProfile();
  const createTicket = useCreateSupportTicket();
  const [date, setDate] = useState<Date | undefined>(undefined);
  const [slot, setSlot] = useState<string | undefined>(undefined);
  const [notes, setNotes] = useState('');

  const minDate = useMemo(() => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d;
  }, []);

  const reset = () => {
    setDate(undefined);
    setSlot(undefined);
    setNotes('');
  };

  const handleClose = (next: boolean) => {
    if (!next) reset();
    onOpenChange(next);
  };

  const isWeekend = (d: Date) => d.getDay() === 0 || d.getDay() === 6;

  const handleConfirm = async () => {
    if (!date || !slot) {
      toast.error('Please pick a date and a time slot.');
      return;
    }
    const formattedDate = format(date, 'yyyy-MM-dd');
    const niceDate = format(date, 'PPP');
    try {
      await createTicket.mutateAsync({
        type: 'ai_agent_request',
        title: `[Schedule] Meeting on ${niceDate} at ${slot}`,
        description:
          `Schedule request from ${user?.email ?? 'user'}.\n` +
          `Requested date: ${formattedDate}\n` +
          `Requested time: ${slot}\n\n` +
          `Notes: ${notes.trim() || '—'}`,
        pageModule: 'Help Center',
        priority: 'medium',
        projectId: undefined,
        attachments: [],
        userName: profile?.display_name || user?.email || 'User',
        userEmail: profile?.email || user?.email || '',
      } as any);
      toast.success('Meeting requested', {
        description: `${niceDate} at ${slot}. The IA Center will confirm shortly.`,
      });
      handleClose(false);
    } catch (e) {
      toast.error('Could not schedule', {
        description: e instanceof Error ? e.message : 'Please try again.',
      });
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <CalendarClock className="h-5 w-5 text-primary" />
            Schedule Service with IA Center
          </DialogTitle>
          <DialogDescription>
            Pick a date and an available time slot. Our team will confirm the meeting by email.
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
          {/* Date */}
          <div className="space-y-2">
            <Label className="text-sm font-medium">Date</Label>
            <div className="rounded-lg border border-border bg-card flex justify-center">
              <Calendar
                mode="single"
                selected={date}
                onSelect={(d) => {
                  setDate(d);
                  setSlot(undefined);
                }}
                disabled={(d) => d < minDate || isWeekend(d)}
                initialFocus
                className={cn('p-3 pointer-events-auto')}
              />
            </div>
            <p className="text-xs text-muted-foreground">
              Weekends are unavailable.
            </p>
          </div>

          {/* Time slots */}
          <div className="space-y-3">
            <Label className="text-sm font-medium">Available time</Label>
            {!date ? (
              <div className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
                Select a date to see available slots.
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-2">
                {TIME_SLOTS.map((time) => {
                  const active = slot === time;
                  return (
                    <button
                      key={time}
                      type="button"
                      onClick={() => setSlot(time)}
                      className={cn(
                        'h-10 rounded-md border text-sm font-medium transition-colors',
                        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                        active
                          ? 'bg-primary text-primary-foreground border-primary'
                          : 'bg-background border-border hover:bg-accent hover:text-accent-foreground',
                      )}
                      aria-pressed={active}
                    >
                      {time}
                    </button>
                  );
                })}
              </div>
            )}

            <div className="space-y-2 pt-2">
              <Label htmlFor="schedule-notes" className="text-sm font-medium">
                Notes (optional)
              </Label>
              <Textarea
                id="schedule-notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Tell us briefly what you'd like to discuss…"
                rows={4}
                maxLength={500}
              />
            </div>
          </div>
        </div>

        {date && slot && (
          <div className="flex items-center gap-2 rounded-md bg-primary/10 text-primary px-3 py-2 text-sm">
            <CheckCircle2 className="h-4 w-4" />
            <span>
              Selected: <strong>{format(date, 'PPP')}</strong> at{' '}
              <strong>{slot}</strong>
            </span>
          </div>
        )}

        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={() => handleClose(false)} disabled={createTicket.isPending}>
            Cancel
          </Button>
          <Button
            onClick={handleConfirm}
            disabled={!date || !slot || createTicket.isPending}
            className="gap-2"
          >
            {createTicket.isPending ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Scheduling…
              </>
            ) : (
              <>
                <CalendarClock className="h-4 w-4" />
                Confirm meeting
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
