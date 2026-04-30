import { useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  Bug,
  HelpCircle,
  Sparkles,
  Lightbulb,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { SupportSearch } from '@/components/support/SupportSearch';
import { SupportQuickCard } from '@/components/support/SupportQuickCard';
import { SupportContactBlock } from '@/components/support/SupportContactBlock';
import { InlineTicketForm } from '@/components/support/InlineTicketForm';
import { TicketsTable } from '@/components/support/TicketsTable';
import { ScheduleServiceDialog } from '@/components/support/ScheduleServiceDialog';
import { SupportChatSheet } from '@/components/support/SupportChatSheet';
import { useSupportTickets } from '@/hooks/useSupportTickets';
import type {
  TicketType,
  TicketPriority,
} from '@/lib/validation/supportSchemas';

/**
 * Support Center page — covers tasks #SUPPT01 to #SUPPT30.
 * Mockup parity: hero search, 5 quick-action cards, "Open new ticket" CTA,
 * inline ticket form, called-status table, floating IA Center contact.
 */
export default function Support() {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [submittedQuery, setSubmittedQuery] = useState('');
  const [defaultType, setDefaultType] = useState<TicketType | undefined>();
  const [defaultPriority, setDefaultPriority] = useState<TicketPriority | undefined>();
  const formRef = useRef<HTMLDivElement | null>(null);
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);

  const { data: tickets = [], isLoading } = useSupportTickets();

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

  const focusForm = (type?: TicketType, priority?: TicketPriority) => {
    setDefaultType(type);
    setDefaultPriority(priority);
    requestAnimationFrame(() => {
      formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };

  return (
    <main className="container mx-auto px-4 py-12 md:py-16 max-w-7xl space-y-14 pb-32">
      {/* Hero + Search */}
      <section className="text-center space-y-5">
        <h1 className="text-4xl md:text-5xl lg:text-6xl font-bold tracking-tight text-foreground">
          How can we help?
        </h1>
        <p className="text-muted-foreground text-base md:text-lg max-w-3xl mx-auto">
          Need help with BRAIN? Report bugs, errors, or questions, and the IA Center will support you.
        </p>
        <div className="pt-6 max-w-5xl mx-auto">
          <SupportSearch
            value={query}
            onChange={setQuery}
            onSubmit={() => setSubmittedQuery(query)}
          />
        </div>
      </section>

      {/* Quick access (5 cards in a row) */}
      <section aria-label="Quick access" className="space-y-5">
        <h2 className="text-2xl font-semibold text-foreground">Quick access</h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-5">
          <SupportQuickCard
            icon={AlertTriangle}
            title="Critical Problem"
            description="Error preventing the use of the platform."
            ctaLabel="Report Urgent"
            accent="critical"
            onAction={() => focusForm('critical', 'high')}
          />
          <SupportQuickCard
            icon={Bug}
            title="Report BUG"
            description="Something is not working as expected."
            ctaLabel="Open call"
            onAction={() => focusForm('bug', 'medium')}
          />
          <SupportQuickCard
            icon={HelpCircle}
            title="Usage Question"
            description="How to use platform features."
            ctaLabel="See FAQ"
            onAction={() => navigate('/faq')}
          />
          <SupportQuickCard
            icon={Sparkles}
            title="Agent AI Request"
            description="Suggestion for a new AI agent."
            ctaLabel="Send Suggestion"
            onAction={() => focusForm('ai_agent_request', 'low')}
          />
          <SupportQuickCard
            icon={Lightbulb}
            title="Others"
            description="See other options for requesting."
            ctaLabel="Send Suggestion"
            onAction={() => focusForm('other', 'low')}
          />
        </div>

        {/* Open new ticket CTA — centered outline button under cards */}
        <div className="flex justify-center pt-4">
          <Button
            variant="outline"
            onClick={() => focusForm()}
            className="h-14 px-10 text-base font-medium border-primary text-primary hover:bg-primary/5 rounded-xl"
          >
            Open new ticket
          </Button>
        </div>
      </section>

      {/* Divider */}
      <div className="border-t border-border" />

      {/* Inline Open a Ticket form */}
      <section ref={formRef} aria-label="Open a Ticket" className="space-y-6">
        <h2 className="text-2xl font-semibold text-foreground">Open a Ticket</h2>
        <InlineTicketForm
          defaultType={defaultType}
          defaultPriority={defaultPriority}
        />
      </section>

      {/* Called Status table */}
      <section aria-label="Called Status" className="space-y-5">
        <div className="flex items-center justify-between">
          <h2 className="text-2xl font-semibold text-foreground">Called Status</h2>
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

      {/* Floating Quick Contact panel */}
      <SupportContactBlock
        onChat={() => setChatOpen(true)}
        onSchedule={() => setScheduleOpen(true)}
      />

      {/* SUPPT10 — Chat with Support */}
      <SupportChatSheet open={chatOpen} onOpenChange={setChatOpen} />

      {/* SUPPT11 — Schedule Service modal */}
      <ScheduleServiceDialog open={scheduleOpen} onOpenChange={setScheduleOpen} />
    </main>
  );
}
