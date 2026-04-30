import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  Bug,
  HelpCircle,
  Sparkles,
  MessageCircleMore,
  Plus,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { SupportSearch } from '@/components/support/SupportSearch';
import { SupportQuickCard } from '@/components/support/SupportQuickCard';
import { SupportContactBlock } from '@/components/support/SupportContactBlock';
import { NewTicketDialog } from '@/components/support/NewTicketDialog';
import { TicketsTable } from '@/components/support/TicketsTable';
import { useSupportTickets } from '@/hooks/useSupportTickets';
import type {
  TicketType,
  TicketPriority,
} from '@/lib/validation/supportSchemas';

/**
 * Support Center page — covers tasks #SUPPT01 to #SUPPT30.
 */
export default function Support() {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [submittedQuery, setSubmittedQuery] = useState('');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [defaultType, setDefaultType] = useState<TicketType | undefined>();
  const [defaultPriority, setDefaultPriority] = useState<TicketPriority | undefined>();

  const { data: tickets = [], isLoading } = useSupportTickets();

  // SUPPT02 — local filter on table by submitted query
  const filteredTickets = useMemo(() => {
    const q = submittedQuery.trim().toLowerCase();
    if (!q) return tickets;
    return tickets.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q) ||
        t.ticket_code.toLowerCase().includes(q),
    );
  }, [tickets, submittedQuery]);

  const openNewTicket = (type?: TicketType, priority?: TicketPriority) => {
    setDefaultType(type);
    setDefaultPriority(priority);
    setDialogOpen(true);
  };

  return (
    <main className="container mx-auto px-4 py-10 md:py-14 max-w-6xl space-y-12">
      {/* Hero + Search (SUPPT01, SUPPT02) */}
      <section className="text-center space-y-4">
        <h1 className="text-3xl md:text-4xl font-bold tracking-tight text-foreground">
          How can we help you?
        </h1>
        <p className="text-muted-foreground max-w-xl mx-auto">
          Search the support center, open a ticket, or talk directly to the IA Center team.
        </p>
        <div className="pt-4">
          <SupportSearch
            value={query}
            onChange={setQuery}
            onSubmit={() => setSubmittedQuery(query)}
          />
        </div>
      </section>

      {/* Quick action cards (SUPPT03–SUPPT07) + Open new ticket (SUPPT08) */}
      <section aria-label="Quick actions" className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-semibold text-foreground">Quick actions</h2>
          <Button onClick={() => openNewTicket()} className="gap-2">
            <Plus className="h-4 w-4" />
            Open new ticket
          </Button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <SupportQuickCard
            icon={AlertTriangle}
            title="Critical Problem"
            description="Something is blocking you from using the platform right now."
            ctaLabel="Report Urgent"
            accent="destructive"
            onAction={() => openNewTicket('critical', 'high')}
          />
          <SupportQuickCard
            icon={Bug}
            title="Report a Bug"
            description="Tell us about an unexpected behavior or error."
            ctaLabel="Open call"
            accent="warning"
            onAction={() => openNewTicket('bug', 'medium')}
          />
          <SupportQuickCard
            icon={HelpCircle}
            title="Usage Question"
            description="Browse the FAQ to learn how to use BRAIN."
            ctaLabel="See FAQ"
            accent="primary"
            onAction={() => navigate('/faq')}
          />
          <SupportQuickCard
            icon={Sparkles}
            title="AI Agent Request"
            description="Suggest a new AI agent for the platform."
            ctaLabel="Send Suggestion"
            accent="primary"
            onAction={() => openNewTicket('ai_agent_request', 'low')}
          />
          <SupportQuickCard
            icon={MessageCircleMore}
            title="Others"
            description="Anything else you'd like to share with our team."
            ctaLabel="Send Suggestion"
            accent="muted"
            onAction={() => openNewTicket('other', 'low')}
          />
        </div>
      </section>

      {/* Quick contact block (SUPPT09–SUPPT11) */}
      <section aria-label="Contact IA Center">
        <SupportContactBlock
          onChat={() => navigate('/chat-brain')}
          onSchedule={() =>
            toast.info('Scheduling coming soon', {
              description: 'Our scheduling tool will be available shortly.',
            })
          }
        />
      </section>

      {/* Tickets table (SUPPT23–SUPPT30) */}
      <section aria-label="Called Status" className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-semibold text-foreground">Called Status</h2>
          {submittedQuery && (
            <button
              type="button"
              className="text-sm text-primary hover:underline"
              onClick={() => {
                setQuery('');
                setSubmittedQuery('');
              }}
            >
              Clear search
            </button>
          )}
        </div>
        <TicketsTable tickets={filteredTickets} isLoading={isLoading} />
      </section>

      <NewTicketDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        defaultType={defaultType}
        defaultPriority={defaultPriority}
      />
    </main>
  );
}
