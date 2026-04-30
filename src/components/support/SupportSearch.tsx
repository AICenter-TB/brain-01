import { Search } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';

interface SupportSearchProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
}

/**
 * SUPPT01 + SUPPT02 — wide search input with prominent primary "Search" button.
 * Mirrors the help-center hero used on FAQ for consistency.
 */
export function SupportSearch({ value, onChange, onSubmit }: SupportSearchProps) {
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit();
      }}
      className="flex w-full gap-3"
      role="search"
    >
      <div className="relative flex-1">
        <Input
          type="search"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="Enter your question"
          aria-label="Search the support center"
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
