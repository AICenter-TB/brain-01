import { useEffect, useMemo, useRef, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Search, Check } from "lucide-react";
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

  const debounceRef = useRef<number | null>(null);

  useEffect(() => {
    if (open) {
      // Carrega lista inicial ao abrir
      void fetchProfiles("");
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;

    // Debounce para não chamar a Edge Function a cada tecla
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
      // IMPORTANT: Não usamos supabase-js direto aqui, para evitar depender de sessão nativa.
      // A listagem vem via Edge Function (profiles-api), que aplica RLS com o JWT real.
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
    } catch (error) {
      setProfiles([]);
      setErrorMessage("Erro ao buscar membros.");
    } finally {
      setLoading(false);
    }
  };

  const filteredProfiles = useMemo(() => {
    // Quando buscamos via API com `busca`, o backend já filtra.
    // Mantemos um fallback local (caso `busca` venha vazio).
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

  const handleSelect = (profile: Profile) => {
    onSelect({
      nome: profile.display_name || "",
      email: profile.email || "",
      cargo: profile.cargo || ""
    });
    onOpenChange(false);
  };

  const isSelected = (email: string | null) => {
    return email ? selectedEmails.includes(email.toLowerCase()) : false;
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[80vh] overflow-hidden flex flex-col">
        <DialogHeader>
          <DialogTitle className="text-xl font-semibold">Select Team Member</DialogTitle>
          <DialogDescription className="sr-only">
            Search and select a pre-registered team member from the directory.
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

        {/* Profile List */}
        <div className="flex-1 overflow-y-auto space-y-6 mt-4 pr-2">
          {loading ? (
            <div className="flex items-center justify-center py-8">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-coral"></div>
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
                    const selected = isSelected(profile.email);
                    return (
                      <Button
                        key={profile.id}
                        variant="outline"
                        className={`h-auto p-4 justify-start gap-3 transition-all ${
                          selected 
                            ? "border-coral bg-coral/10 cursor-not-allowed opacity-60" 
                            : "hover:border-coral hover:bg-coral/5"
                        }`}
                        onClick={() => !selected && handleSelect(profile)}
                        disabled={selected}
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

                        {selected && (
                          <Check className="w-5 h-5 text-coral flex-shrink-0" />
                        )}
                      </Button>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default TeamMemberModal;
