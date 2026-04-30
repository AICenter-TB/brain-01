import { format } from 'date-fns';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  TYPE_LABELS,
  STATUS_LABELS,
  type TicketType,
} from '@/lib/validation/supportSchemas';
import type { SupportTicket } from '@/hooks/useSupportTickets';
import { useSecureAuth } from '@/hooks/useSecureAuth';
import { ResponsibleCell } from './ResponsibleCell';

interface TicketsTableProps {
  tickets: SupportTicket[];
  isLoading?: boolean;
}

/**
 * SUPPT23–SUPPT30 — "Called Status" table.
 * Mockup parity: status rendered as colored text (Open=amber, Review=green, Close=red).
 */
const statusColor: Record<string, string> = {
  open: 'text-amber-500',
  review: 'text-emerald-500',
  closed: 'text-destructive',
};

export function TicketsTable({ tickets, isLoading }: TicketsTableProps) {
  const { isAdmin } = useSecureAuth();
  const canEditResponsible = isAdmin();

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (tickets.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-border p-10 text-center">
        <p className="text-sm text-muted-foreground">
          You haven't opened any tickets yet.
        </p>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-border overflow-hidden bg-card">
      <Table>
        <TableHeader>
          <TableRow className="bg-muted/40 hover:bg-muted/40">
            <TableHead className="font-semibold text-foreground">ID</TableHead>
            <TableHead className="font-semibold text-foreground">Title</TableHead>
            <TableHead className="font-semibold text-foreground">Type</TableHead>
            <TableHead className="font-semibold text-foreground">Project</TableHead>
            <TableHead className="font-semibold text-foreground">Opening Date</TableHead>
            <TableHead className="font-semibold text-foreground">Status</TableHead>
            <TableHead className="font-semibold text-foreground">Responsible</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {tickets.map((t) => (
            <TableRow key={t.id}>
              <TableCell className="font-mono text-xs text-muted-foreground">
                #{t.ticket_code}
              </TableCell>
              <TableCell className="font-medium max-w-xs truncate">{t.title}</TableCell>
              <TableCell className="text-muted-foreground">
                {TYPE_LABELS[t.type as TicketType] ?? t.type}
              </TableCell>
              <TableCell className="text-muted-foreground">
                {t.project_name ?? '—'}
              </TableCell>
              <TableCell className="text-muted-foreground whitespace-nowrap">
                {format(new Date(t.created_at), 'dd/MM/yyyy')}
              </TableCell>
              <TableCell
                className={cn('font-medium', statusColor[t.status] ?? 'text-foreground')}
              >
                {STATUS_LABELS[t.status] ?? t.status}
              </TableCell>
              <TableCell className="min-w-[200px]">
                <ResponsibleCell ticket={t} canEdit={canEditResponsible} />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
