import { useState, useEffect, useRef, useMemo } from "react";
import { Check, User, Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { teamMemberService, type TeamMemberSuggestion } from "@/lib/services/teamMemberService";
import { cn } from "@/lib/utils";

interface TeamMemberAutocompleteProps {
  value: string;
  onChange: (value: string) => void;
  onMemberSelect?: (member: TeamMemberSuggestion) => void;
  placeholder?: string;
  className?: string;
}

const TeamMemberAutocomplete = ({
  value,
  onChange,
  onMemberSelect,
  placeholder = "Ex: John Smith",
  className
}: TeamMemberAutocompleteProps) => {
  const [open, setOpen] = useState(false);
  const [suggestions, setSuggestions] = useState<TeamMemberSuggestion[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  
  const abortControllerRef = useRef<AbortController | null>(null);
  const debounceTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // Debounced search effect
  useEffect(() => {
    // Clear previous timeout
    if (debounceTimeoutRef.current) {
      clearTimeout(debounceTimeoutRef.current);
    }

    // Clear suggestions immediately for short queries
    if (value.length < 3) {
      setSuggestions([]);
      setIsLoading(false);
      return;
    }

    // Set new timeout for search
    debounceTimeoutRef.current = setTimeout(async () => {
      // Cancel previous request
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }

      // Create new abort controller
      abortControllerRef.current = new AbortController();
      
      setIsLoading(true);
      
      try {
        const results = await teamMemberService.searchTeamMembers(
          value, 
          abortControllerRef.current.signal
        );
        setSuggestions(results);
      } catch (error: any) {
        if (error.name !== 'AbortError') {
          console.error('Error searching profiles:', error);
          setSuggestions([]);
        }
      } finally {
        setIsLoading(false);
      }
    }, 300); // Reduced debounce time

    // Cleanup
    return () => {
      if (debounceTimeoutRef.current) {
        clearTimeout(debounceTimeoutRef.current);
      }
    };
  }, [value]); // Only depend on value

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
      if (debounceTimeoutRef.current) {
        clearTimeout(debounceTimeoutRef.current);
      }
    };
  }, []);

  const handleInputChange = (inputValue: string) => {
    onChange(inputValue);
    
    // Auto-open popover when typing
    if (inputValue.length >= 3 && !open) {
      setOpen(true);
    }
    if (inputValue.length < 3 && open) {
      setOpen(false);
    }
  };

  const handleMemberSelect = (member: TeamMemberSuggestion) => {
    onChange(member.nome);
    setOpen(false);
    onMemberSelect?.(member);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      setOpen(false);
    }
    if (e.key === "ArrowDown" && !open && value.length >= 3) {
      setOpen(true);
    }
  };

  return (
    <div className="space-y-2">
      <Label className="text-sm font-medium text-foreground">
        Full Name *
      </Label>
      
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <div className="relative">
            <Input
              value={value}
              onChange={(e) => handleInputChange(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={placeholder}
              className={cn(
                "focus-visible:ring-2 focus-visible:ring-ring pr-8",
                className
              )}
            />
            <Search className="absolute right-2 top-1/2 transform -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          </div>
        </PopoverTrigger>
        
        <PopoverContent className="w-[var(--radix-popover-trigger-width)] p-0" align="start">
          <Command>
            <CommandList>
              {isLoading ? (
                <div className="p-2 space-y-2">
                  {[1, 2, 3].map((i) => (
                    <div key={i} className="flex items-center gap-3 py-2">
                      <Skeleton className="w-8 h-8 rounded-full" />
                      <div className="flex-1 space-y-1">
                        <Skeleton className="h-4 w-32" />
                        <Skeleton className="h-3 w-48" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : suggestions.length > 0 ? (
                <CommandGroup>
                  {suggestions.map((member) => (
                    <CommandItem
                      key={member.email}
                      value={member.nome}
                      onSelect={() => handleMemberSelect(member)}
                      className="flex items-center justify-between py-3 cursor-pointer hover:bg-accent"
                    >
                      <div className="flex items-center gap-3">
                       <div className="w-8 h-8 rounded-full bg-white dark:bg-background border border-border flex items-center justify-center">
                          <User className="w-4 h-4 text-muted-foreground" />
                        </div>
                        <div className="flex flex-col">
                          <span className="font-medium text-foreground">{member.nome}</span>
                          <span className="text-sm text-muted-foreground">{member.email}</span>
                        </div>
                      </div>
                      
                      <div className="flex items-center gap-2">
                        {member.frequency > 1 && (
                          <Badge variant="secondary" className="text-xs">
                            {member.frequency}x
                          </Badge>
                        )}
                        <Check className="w-4 h-4 text-primary" />
                      </div>
                    </CommandItem>
                  ))}
                </CommandGroup>
              ) : value.length >= 3 ? (
                <CommandEmpty>
                  <div className="flex flex-col items-center py-6 text-center">
                    <User className="w-8 h-8 text-muted-foreground mb-2" />
                    <div className="text-sm font-medium text-foreground">No members found</div>
                    <div className="text-xs text-muted-foreground mt-1">
                      Continue typing to create a new member
                    </div>
                  </div>
                </CommandEmpty>
              ) : null}
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
      
      {value.length >= 3 && suggestions.length === 0 && !isLoading && (
        <div className="text-xs text-muted-foreground mt-1">
          <span className="inline-flex items-center gap-1">
            <User className="w-3 h-3" />
            New team member
          </span>
        </div>
      )}
    </div>
  );
};

export default TeamMemberAutocomplete;