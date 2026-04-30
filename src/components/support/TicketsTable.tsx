import { format } from 'date-fns';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Loader2 } from 'lucide-react';
import {
  TYPE_LABELS,
  STATUS_LABELS,
  type TicketType,
} from '@/lib/validation/supportSchemas';
import type { SupportTicket } from '@/hooks/useSupportTickets';

interface TicketsTableProps {
  tickets: SupportTicket[];
  isLoading?: boolean;
}

const statusVariant: Record<string, 'default' | 'secondary' | 'outline'> = {
  open: 'default',
  review: 'secondary',
  closed: 'outline',
};

export function TicketsTable({ tickets, isLoading }: TicketsTableProps) {
  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (tickets.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-border p-10 text-center">
        <p className="text-sm text-muted-foreground">
          You haven't opened any tickets yet.
        </p>
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-border overflow-hidden">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>ID</TableHead>
            <TableHead>Title</TableHead>
            <TableHead>Type</TableHead>
            <TableHead>Project</TableHead>
            <TableHead>Opening Date</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>Responsible</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {tickets.map((t) => (
            <TableRow key={t.id}>
              <TableCell className="font-mono text-xs">{t.ticket_code}</TableCell>
              <TableCell className="font-medium max-w-xs truncate">{t.title}</TableCell>
              <TableCell>
                <Badge variant="outline">
                  {TYPE_LABELS[t.type as TicketType] ?? t.type}
                </Badge>
              </TableCell>
              <TableCell className="text-muted-foreground">
                {t.project_name ?? '—'}
              </TableCell>
              <TableCell className="text-muted-foreground whitespace-nowrap">
                {format(new Date(t.created_at), 'MMM d, yyyy')}
              </TableCell>
              <TableCell>
                <Badge variant={statusVariant[t.status] ?? 'outline'}>
                  {STATUS_LABELS[t.status] ?? t.status}
                </Badge>
              </TableCell>
              <TableCell className="text-muted-foreground">
                {t.responsible_name ?? 'Unassigned'}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
