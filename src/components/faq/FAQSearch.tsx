import { Search } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';

interface FAQSearchProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
}

/**
 * FAQ01 + FAQ02 — Search input and Search button.
 * Submitting on Enter or clicking the button triggers the parent's filter.
 * Empty value falls back to the full list (handled by parent).
 */
export function FAQSearch({ value, onChange, onSubmit }: FAQSearchProps) {
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit();
      }}
      className="flex w-full max-w-2xl mx-auto gap-2"
      role="search"
      aria-label="Search FAQ"
    >
      <div className="relative flex-1">
        <Search
          className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none"
          aria-hidden="true"
        />
        <Input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="Type your question"
          aria-label="Type your question"
          className="pl-10 h-12 bg-card border-border"
        />
      </div>
      <Button type="submit" size="lg" className="h-12 px-6">
        Search
      </Button>
    </form>
  );
}
