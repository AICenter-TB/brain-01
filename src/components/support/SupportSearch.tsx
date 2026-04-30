import { Search } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';

interface SupportSearchProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
}

/**
 * SUPPT01 + SUPPT02 — search input with Enter key + Search button.
 */
export function SupportSearch({ value, onChange, onSubmit }: SupportSearchProps) {
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit();
      }}
      className="flex w-full max-w-2xl mx-auto gap-2"
      role="search"
    >
      <div className="relative flex-1">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input
          type="search"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="Enter your question"
          aria-label="Search the support center"
          className="pl-9 h-11"
        />
      </div>
      <Button type="submit" className="h-11 px-6">
        Search
      </Button>
    </form>
  );
}
