import { useState } from 'react';
import { Check, ChevronDown, Loader2, UserCircle2, X } from 'lucide-react';
import { toast } from 'sonner';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { cn } from '@/lib/utils';
import {
  useAssignResponsible,
  useSupportResponsibles,
  type SupportTicket,
} from '@/hooks/useSupportTickets';

interface ResponsibleCellProps {
  ticket: SupportTicket;
  /** Whether the current user can change the responsible (admin). */
  canEdit: boolean;
}

function initials(name: string | null | undefined) {
  if (!name) return '?';
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('');
}

/**
 * SUPPT30 — Responsible column cell.
 * - Read-only for regular users (shows assigned name + avatar or "Unassigned").
 * - Admins get a popover to assign / change / unassign the responsible.
 */
export function ResponsibleCell({ ticket, canEdit }: ResponsibleCellProps) {
  const [open, setOpen] = useState(false);
  const { data: responsibles = [], isLoading } = useSupportResponsibles(canEdit && open);
  const assign = useAssignResponsible();

  const display = ticket.responsible_name ? (
    <div className="flex items-center gap-2 min-w-0">
      <Avatar className="h-7 w-7 shrink-0">
        {ticket.responsible_avatar ? (
          <AvatarImage src={ticket.responsible_avatar} alt={ticket.responsible_name} />
        ) : null}
        <AvatarFallback className="text-[10px] bg-primary/10 text-primary font-semibold">
          {initials(ticket.responsible_name)}
        </AvatarFallback>
      </Avatar>
      <span className="truncate text-sm text-foreground">
        {ticket.responsible_name}
      </span>
    </div>
  ) : (
    <div className="flex items-center gap-2 text-muted-foreground">
      <UserCircle2 className="h-5 w-5" />
      <span className="text-sm italic">Unassigned</span>
    </div>
  );

  if (!canEdit) {
    return display;
  }

  const handlePick = async (responsibleId: string | null) => {
    try {
      await assign.mutateAsync({ id: ticket.id, responsibleId });
      toast.success(responsibleId ? 'Responsible assigned' : 'Responsible cleared');
      setOpen(false);
    } catch (e) {
      toast.error('Could not update responsible', {
        description: e instanceof Error ? e.message : undefined,
      });
    }
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          className={cn(
            'flex items-center gap-2 w-full text-left rounded-md px-2 py-1 -mx-2',
            'hover:bg-accent hover:text-accent-foreground transition-colors',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
          )}
          aria-label="Change responsible"
        >
          <div className="flex-1 min-w-0">{display}</div>
          <ChevronDown className="h-3.5 w-3.5 opacity-50 shrink-0" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-72 p-0">
        <div className="px-3 py-2 border-b border-border flex items-center justify-between">
          <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
            Assign responsible
          </span>
          {ticket.responsible_id && (
            <Button
              variant="ghost"
              size="sm"
              className="h-7 text-xs gap-1"
              onClick={() => handlePick(null)}
              disabled={assign.isPending}
            >
              <X className="h-3 w-3" />
              Clear
            </Button>
          )}
        </div>
        <div className="max-h-64 overflow-y-auto py-1">
          {isLoading ? (
            <div className="flex items-center justify-center py-6 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin mr-2" /> Loading…
            </div>
          ) : responsibles.length === 0 ? (
            <p className="px-3 py-6 text-center text-sm text-muted-foreground">
              No team members available.
            </p>
          ) : (
            responsibles.map((r) => {
              const selected = r.id === ticket.responsible_id;
              return (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => handlePick(r.id)}
                  disabled={assign.isPending}
                  className={cn(
                    'w-full flex items-center gap-2 px-3 py-2 text-left text-sm',
                    'hover:bg-accent hover:text-accent-foreground transition-colors',
                    selected && 'bg-accent/40',
                  )}
                >
                  <Avatar className="h-7 w-7 shrink-0">
                    {r.avatar ? <AvatarImage src={r.avatar} alt={r.name} /> : null}
                    <AvatarFallback className="text-[10px] bg-primary/10 text-primary font-semibold">
                      {initials(r.name)}
                    </AvatarFallback>
                  </Avatar>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{r.name}</p>
                    {r.email && (
                      <p className="truncate text-xs text-muted-foreground">{r.email}</p>
                    )}
                  </div>
                  {selected && <Check className="h-4 w-4 text-primary shrink-0" />}
                </button>
              );
            })
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
