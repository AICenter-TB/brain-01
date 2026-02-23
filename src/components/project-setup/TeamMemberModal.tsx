import { useEffect, useMemo, useRef, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Search, Check, UserPlus } from "lucide-react";
import { entityApi } from "@/lib/secureClient";

interface Profile {
  id: string;
  display_name: string | null;
  email: string | null;
  cargo: string | null;
  foto_perfil: string | null;
}

interface TeamMemberModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelect: (member: { nome: string; email: string; cargo: string }) => void;
  selectedEmails?: string[];
}

const TeamMemberModal = ({ open, onOpenChange, onSelect, selectedEmails = [] }: TeamMemberModalProps) => {
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Multi-select: track selected profiles in this session
  const [pendingSelections, setPendingSelections] = useState<Profile[]>([]);

  const debounceRef = useRef<number | null>(null);

  // Reset pending selections when modal opens
  useEffect(() => {
    if (open) {
      setPendingSelections([]);
      void fetchProfiles("");
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;

    if (debounceRef.current) {
      window.clearTimeout(debounceRef.current);
    }
    debounceRef.current = window.setTimeout(() => {
      void fetchProfiles(searchTerm);
    }, 250);

    return () => {
      if (debounceRef.current) {
        window.clearTimeout(debounceRef.current);
        debounceRef.current = null;
      }
    };
  }, [open, searchTerm]);

  const fetchProfiles = async (busca: string) => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const { data, error } = await entityApi.call<Profile[]>("profiles-api", "listar", {
        page: 1,
        limit: 200,
        busca: busca?.trim() ? busca.trim() : undefined,
      });

      if (error) {
        setProfiles([]);
        setErrorMessage(error.message || "Erro ao buscar membros.");
        return;
      }

      setProfiles(data || []);
    } catch {
      setProfiles([]);
      setErrorMessage("Erro ao buscar membros.");
    } finally {
      setLoading(false);
    }
  };

  const filteredProfiles = useMemo(() => {
    const searchLower = searchTerm.trim().toLowerCase();
    if (!searchLower) return profiles;
    return profiles.filter((profile) => {
      return (
        profile.display_name?.toLowerCase().includes(searchLower) ||
        profile.email?.toLowerCase().includes(searchLower) ||
        profile.cargo?.toLowerCase().includes(searchLower)
      );
    });
  }, [profiles, searchTerm]);

  // Group profiles by cargo
  const groupedProfiles = filteredProfiles.reduce((acc, profile) => {
    const cargo = profile.cargo || "Not assigned";
    if (!acc[cargo]) {
      acc[cargo] = [];
    }
    acc[cargo].push(profile);
    return acc;
  }, {} as Record<string, Profile[]>);

  const getInitials = (name: string | null) => {
    if (!name) return "?";
    return name.split(" ").map(n => n[0]).join("").toUpperCase().slice(0, 2);
  };

  // Check if a profile is already in the project team
  const isAlreadyInTeam = (email: string | null) => {
    return email ? selectedEmails.includes(email.toLowerCase()) : false;
  };

  // Check if a profile is pending selection in this session
  const isPendingSelected = (email: string | null) => {
    if (!email) return false;
    return pendingSelections.some(p => p.email?.toLowerCase() === email.toLowerCase());
  };

  const toggleSelection = (profile: Profile) => {
    if (isAlreadyInTeam(profile.email)) return;

    if (isPendingSelected(profile.email)) {
      setPendingSelections(prev => prev.filter(p => p.email?.toLowerCase() !== profile.email?.toLowerCase()));
    } else {
      setPendingSelections(prev => [...prev, profile]);
    }
  };

  const handleConfirm = () => {
    // Add all pending selections
    pendingSelections.forEach(profile => {
      onSelect({
        nome: profile.display_name || "",
        email: profile.email || "",
        cargo: profile.cargo || "",
      });
    });
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[80vh] overflow-hidden flex flex-col">
        <DialogHeader>
          <DialogTitle className="text-xl font-semibold">Select Team Members</DialogTitle>
          <DialogDescription>
            Select one or more members from the directory, then click "Add Selected" to confirm.
          </DialogDescription>
        </DialogHeader>

        {/* Search */}
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input
            placeholder="Search by name, email or position..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-10"
          />
        </div>

        {/* Pending selection count */}
        {pendingSelections.length > 0 && (
          <div className="flex items-center gap-2 px-1">
            <Badge variant="default" className="text-xs gap-1">
              <UserPlus className="w-3 h-3" />
              {pendingSelections.length} selected
            </Badge>
            <div className="flex -space-x-2">
              {pendingSelections.slice(0, 5).map(p => (
                <Avatar key={p.id} className="h-6 w-6 border-2 border-background">
                  <AvatarImage src={p.foto_perfil || undefined} />
                  <AvatarFallback className="text-[8px] bg-primary text-primary-foreground">
                    {getInitials(p.display_name)}
                  </AvatarFallback>
                </Avatar>
              ))}
              {pendingSelections.length > 5 && (
                <div className="h-6 w-6 rounded-full bg-muted border-2 border-background flex items-center justify-center text-[8px] font-bold text-muted-foreground">
                  +{pendingSelections.length - 5}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Profile List */}
        <div className="flex-1 overflow-y-auto space-y-6 mt-2 pr-2">
          {loading ? (
            <div className="flex items-center justify-center py-8">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
            </div>
          ) : errorMessage ? (
            <div className="text-center py-8 text-muted-foreground">
              {errorMessage}
            </div>
          ) : Object.keys(groupedProfiles).length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              No members found
            </div>
          ) : (
            Object.entries(groupedProfiles).map(([cargo, members]) => (
              <div key={cargo}>
                <div className="flex items-center gap-2 mb-3">
                  <Badge variant="outline" className="text-xs font-medium">
                    {cargo}
                  </Badge>
                  <span className="text-xs text-muted-foreground">({members.length})</span>
                </div>
                
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {members.map((profile) => {
                    const alreadyInTeam = isAlreadyInTeam(profile.email);
                    const pendingSelected = isPendingSelected(profile.email);
                    const isChecked = alreadyInTeam || pendingSelected;

                    return (
                      <Button
                        key={profile.id}
                        variant="outline"
                        className={`h-auto p-4 justify-start gap-3 transition-all ${
                          alreadyInTeam
                            ? "border-muted bg-muted/30 cursor-not-allowed opacity-50"
                            : pendingSelected
                            ? "border-primary bg-primary/10 ring-2 ring-primary/30"
                            : "hover:border-primary hover:bg-primary/5"
                        }`}
                        onClick={() => toggleSelection(profile)}
                        disabled={alreadyInTeam}
                      >
                        <Avatar className="h-12 w-12 border-2 border-border">
                          <AvatarImage src={profile.foto_perfil || undefined} />
                          <AvatarFallback className="bg-muted text-muted-foreground font-medium">
                            {getInitials(profile.display_name)}
                          </AvatarFallback>
                        </Avatar>
                        
                        <div className="flex-1 text-left min-w-0">
                          <p className="font-medium text-foreground truncate">
                            {profile.display_name || "No name"}
                          </p>
                          <p className="text-sm text-muted-foreground truncate">
                            {profile.email}
                          </p>
                        </div>

                        {isChecked && (
                          <div className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 ${
                            alreadyInTeam ? "bg-muted-foreground/20" : "bg-primary"
                          }`}>
                            <Check className={`w-4 h-4 ${alreadyInTeam ? "text-muted-foreground" : "text-primary-foreground"}`} />
                          </div>
                        )}
                      </Button>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </div>

        {/* Footer with Save button */}
        <DialogFooter className="mt-4 pt-4 border-t border-border">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            onClick={handleConfirm}
            disabled={pendingSelections.length === 0}
            className="gap-2"
          >
            <UserPlus className="w-4 h-4" />
            Add Selected ({pendingSelections.length})
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default TeamMemberModal;
