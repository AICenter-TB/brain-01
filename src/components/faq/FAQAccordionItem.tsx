import * as AccordionPrimitive from '@radix-ui/react-accordion';
import { Plus, Minus } from 'lucide-react';
import { AccordionItem, AccordionContent } from '@/components/ui/accordion';
import { cn } from '@/lib/utils';

interface FAQAccordionItemProps {
  value: string;
  question: string;
  answer: string;
}

/**
 * FAQ08, FAQ09, FAQ11, FAQ12 — Accordion item with custom +/- icon.
 * Mockup parity: taller items, generous padding, icon aligned right.
 */
export function FAQAccordionItem({ value, question, answer }: FAQAccordionItemProps) {
  return (
    <AccordionItem
      value={value}
      className={cn(
        'group rounded-xl border border-border bg-card px-5 transition-colors',
        'data-[state=open]:border-primary/40',
      )}
    >
      <AccordionPrimitive.Header className="flex">
        <AccordionPrimitive.Trigger
          className={cn(
            'flex flex-1 items-center justify-between gap-4 py-5 text-left text-base font-medium',
            'text-foreground transition-all hover:text-primary focus-visible:outline-none',
          )}
        >
          <span className="flex-1">{question}</span>
          <span
            className="flex h-6 w-6 shrink-0 items-center justify-center text-foreground/70 transition-colors group-data-[state=open]:text-primary"
            aria-hidden="true"
          >
            <Plus className="h-5 w-5 group-data-[state=open]:hidden" strokeWidth={2} />
            <Minus className="hidden h-5 w-5 group-data-[state=open]:block" strokeWidth={2} />
          </span>
        </AccordionPrimitive.Trigger>
      </AccordionPrimitive.Header>
      <AccordionContent className="text-sm leading-relaxed text-muted-foreground whitespace-pre-line pb-5 pt-0">
        {answer}
      </AccordionContent>
    </AccordionItem>
  );
}
