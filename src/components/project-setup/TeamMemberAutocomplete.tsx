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

  // Memoized search function
  const performSearch = useMemo(() => {
    return async (query: string) => {
      if (query.length < 2) {
        setSuggestions([]);
        setIsLoading(false);
        return;
      }

      // Cancel previous request
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }

      // Create new abort controller
      abortControllerRef.current = new AbortController();
      
      setIsLoading(true);
      
      try {
        const results = await teamMemberService.searchTeamMembers(
          query, 
          abortControllerRef.current.signal
        );
        setSuggestions(results);
      } catch (error: any) {
        if (error.name !== 'AbortError') {
          console.error('Error searching team members:', error);
          setSuggestions([]);
        }
      } finally {
        setIsLoading(false);
      }
    };
  }, []);

  // Optimized debounced search effect
  useEffect(() => {
    // Clear previous timeout
    if (debounceTimeoutRef.current) {
      clearTimeout(debounceTimeoutRef.current);
    }

    // Set new timeout with longer debounce
    debounceTimeoutRef.current = setTimeout(() => {
      performSearch(value);
    }, 500);

    // Cleanup
    return () => {
      if (debounceTimeoutRef.current) {
        clearTimeout(debounceTimeoutRef.current);
      }
    };
  }, [value, performSearch]);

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
    if (inputValue.length >= 2 && !open) {
      setOpen(true);
    }
    if (inputValue.length < 2 && open) {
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
    if (e.key === "ArrowDown" && !open && value.length >= 2) {
      setOpen(true);
    }
  };

  return (
    <div className="space-y-2">
      <Label className="text-sm font-medium text-slate-700">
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
                "focus-visible:ring-2 focus-visible:ring-[#E74266]/40 pr-8",
                className
              )}
            />
            <Search className="absolute right-2 top-1/2 transform -translate-y-1/2 w-4 h-4 text-slate-400" />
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
                      className="flex items-center justify-between py-3 cursor-pointer"
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center">
                          <User className="w-4 h-4 text-slate-600" />
                        </div>
                        <div className="flex flex-col">
                          <span className="font-medium text-slate-900">{member.nome}</span>
                          <span className="text-sm text-slate-500">{member.email}</span>
                        </div>
                      </div>
                      
                      <div className="flex items-center gap-2">
                        {member.frequency > 1 && (
                          <Badge variant="secondary" className="text-xs">
                            {member.frequency}x
                          </Badge>
                        )}
                        <Check className="w-4 h-4 text-slate-400" />
                      </div>
                    </CommandItem>
                  ))}
                </CommandGroup>
              ) : value.length >= 2 ? (
                <CommandEmpty>
                  <div className="flex flex-col items-center py-6 text-center">
                    <User className="w-8 h-8 text-slate-400 mb-2" />
                    <div className="text-sm font-medium text-slate-600">No members found</div>
                    <div className="text-xs text-slate-500 mt-1">
                      Continue typing to create a new member
                    </div>
                  </div>
                </CommandEmpty>
              ) : null}
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
      
      {value.length >= 2 && suggestions.length === 0 && !isLoading && (
        <div className="text-xs text-slate-500 mt-1">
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