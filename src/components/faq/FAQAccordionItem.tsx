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
 * Closed: shows question + "+" icon.
 * Open: shows question + answer + "-" icon.
 */
export function FAQAccordionItem({ value, question, answer }: FAQAccordionItemProps) {
  return (
    <AccordionItem
      value={value}
      className={cn(
        'group rounded-lg border border-border bg-card px-4 transition-colors',
        'data-[state=open]:border-primary/40 data-[state=open]:bg-card',
      )}
    >
      <AccordionPrimitive.Header className="flex">
        <AccordionPrimitive.Trigger
          className={cn(
            'flex flex-1 items-center justify-between gap-4 py-4 text-left text-sm font-medium',
            'text-foreground transition-all hover:text-primary focus-visible:outline-none',
          )}
        >
          <span className="flex-1">{question}</span>
          <span
            className={cn(
              'flex h-6 w-6 shrink-0 items-center justify-center rounded-full',
              'bg-muted text-muted-foreground transition-colors',
              'group-data-[state=open]:bg-primary group-data-[state=open]:text-primary-foreground',
            )}
            aria-hidden="true"
          >
            <Plus className="h-3.5 w-3.5 group-data-[state=open]:hidden" />
            <Minus className="hidden h-3.5 w-3.5 group-data-[state=open]:block" />
          </span>
        </AccordionPrimitive.Trigger>
      </AccordionPrimitive.Header>
      <AccordionContent className="text-sm leading-relaxed text-muted-foreground whitespace-pre-line pb-4 pt-0">
        {answer}
      </AccordionContent>
    </AccordionItem>
  );
}
