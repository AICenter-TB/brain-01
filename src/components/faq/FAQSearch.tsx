import { Search } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';

interface FAQSearchProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
}

/**
 * FAQ01 + FAQ02 — Wide search input with prominent primary "Search" button.
 * Matches the help-center hero layout: full-width field on the left, CTA on the right.
 */
export function FAQSearch({ value, onChange, onSubmit }: FAQSearchProps) {
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit();
      }}
      className="flex w-full gap-3"
      role="search"
      aria-label="Search FAQ"
    >
      <div className="relative flex-1">
        <Input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="Type your question"
          aria-label="Type your question"
          className="h-14 rounded-xl bg-card border-border px-5 text-base shadow-sm"
        />
      </div>
      <Button
        type="submit"
        className="h-14 rounded-xl px-8 text-base font-medium shadow-sm"
      >
        <Search className="h-5 w-5 mr-2" aria-hidden="true" />
        Search
      </Button>
    </form>
  );
}
