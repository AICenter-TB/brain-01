import React, { useState, useCallback, useMemo } from "react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Users, Plus, Trash2, Loader2, Search, Briefcase, ChevronDown, ChevronUp
} from "lucide-react";
import { secureClient } from "@/lib/secureClient";
import { toast } from "sonner";
import type { ProjectDeliverable, ProjectTask } from "@/hooks/useProjectDetails";

// ─── Types ───
interface TeamMember {
  id: string;
  nome: string;
  email: string;
  cargo: string;
  papel: string;
  foto_perfil?: string | null;
}

interface ProfileSuggestion {
  id: string;
  display_name: string;
  email: string;
  cargo: string | null;
  foto_perfil: string | null;
}

interface ProjectTeamManagerProps {
  projectId: string;
  teamMembers: TeamMember[];
  deliverables: ProjectDeliverable[];
  canEdit: boolean;
  onRefresh: () => void;
}

// ─── Helpers ───
function getInitials(name: string) {
  return name?.split(" ").map(n => n[0]).join("").slice(0, 2).toUpperCase() || "?";
}

function getTasksForMember(member: TeamMember, deliverables: ProjectDeliverable[]): (ProjectTask & { deliverableName?: string; deliverableColor?: string })[] {
  const tasks: (ProjectTask & { deliverableName?: string; deliverableColor?: string })[] = [];
  deliverables.forEach(d => {
    (d.project_tasks || []).forEach(t => {
      if (t.assignee_id === member.id || t.assignee_id === member.email) {
        tasks.push({ ...t, deliverableName: d.name, deliverableColor: d.color });
      }
    });
  });
  return tasks;
}

// ─── Add Member Dialog ───
function AddMemberDialog({ open, onOpenChange, projectId, existingEmails, onAdded }: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  projectId: string;
  existingEmails: string[];
  onAdded: () => void;
}) {
  const [search, setSearch] = useState("");
  const [suggestions, setSuggestions] = useState<ProfileSuggestion[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [isAdding, setIsAdding] = useState(false);
  const [selectedRole, setSelectedRole] = useState("Specialist");

  const handleSearch = useCallback(async (query: string) => {
    setSearch(query);
    if (query.length < 2) { setSuggestions([]); return; }

    setIsSearching(true);
    try {
      const { data, error } = await secureClient
        .from("profiles")
        .select("id, display_name, email, cargo, foto_perfil")
        .ilike("display_name", `%${query}%`)
        .not("display_name", "is", null)
        .not("email", "is", null)
        .limit(10)
        .execute();

      if (!error && data) {
        setSuggestions(data.filter((p: any) => !existingEmails.includes(p.email)));
      }
    } catch { /* silent */ }
    setIsSearching(false);
  }, [existingEmails]);

  const handleAdd = useCallback(async (profile: ProfileSuggestion) => {
    setIsAdding(true);
    try {
      const { error } = await secureClient
        .from("project_team_members")
        .insert({
          project_id: projectId,
          nome: profile.display_name,
          email: profile.email,
          cargo: profile.cargo || "",
          papel: selectedRole,
        });

      if (error) throw error;
      toast.success(`${profile.display_name} added to team`);
      onAdded();
      onOpenChange(false);
      setSearch("");
      setSuggestions([]);
    } catch (err: any) {
      console.error("Error adding team member:", err);
      toast.error("Failed to add team member");
    }
    setIsAdding(false);
  }, [projectId, selectedRole, onAdded, onOpenChange]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md max-h-[80vh] overflow-hidden flex flex-col">
        <DialogHeader>
          <DialogTitle>Add Team Member</DialogTitle>
          <DialogDescription>Search for a user by name to add to this project.</DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search by name..."
              value={search}
              onChange={(e) => handleSearch(e.target.value)}
              className="pl-9"
            />
          </div>

          <div>
            <Label className="text-xs">Role in project</Label>
            <Input
              value={selectedRole}
              onChange={(e) => setSelectedRole(e.target.value)}
              placeholder="e.g. Specialist, Designer, PM"
              className="mt-1"
            />
          </div>
        </div>

        <ScrollArea className="flex-1 max-h-[300px] mt-2">
          <div className="space-y-1.5 pr-2">
            {isSearching && (
              <div className="flex items-center justify-center py-6">
                <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
              </div>
            )}
            {!isSearching && suggestions.length === 0 && search.length >= 2 && (
              <p className="text-center text-sm text-muted-foreground py-6">No users found.</p>
            )}
            {suggestions.map((profile) => (
              <Button
                key={profile.id}
                variant="outline"
                className="w-full h-auto p-3 justify-start gap-3 hover:border-primary hover:bg-primary/5"
                onClick={() => handleAdd(profile)}
                disabled={isAdding}
              >
                <Avatar className="h-9 w-9 border border-border">
                  <AvatarImage src={profile.foto_perfil || undefined} />
                  <AvatarFallback className="text-[10px] bg-primary/10 text-primary font-bold">
                    {getInitials(profile.display_name)}
                  </AvatarFallback>
                </Avatar>
                <div className="flex-1 text-left min-w-0">
                  <p className="font-medium text-sm truncate">{profile.display_name}</p>
                  <p className="text-xs text-muted-foreground truncate">{profile.email}</p>
                </div>
                {profile.cargo && (
                  <Badge variant="secondary" className="text-[10px] shrink-0">{profile.cargo}</Badge>
                )}
              </Button>
            ))}
          </div>
        </ScrollArea>
      </DialogContent>
    </Dialog>
  );
}

// ─── Member Row ───
function MemberRow({ member, tasks, canEdit, onRemove }: {
  member: TeamMember;
  tasks: (ProjectTask & { deliverableName?: string; deliverableColor?: string })[];
  canEdit: boolean;
  onRemove: (m: TeamMember) => void;
}) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div className="border rounded-lg overflow-hidden">
      <div
        className="flex items-center justify-between p-3 cursor-pointer hover:bg-muted/30 transition-colors"
        onClick={() => tasks.length > 0 && setExpanded(!expanded)}
      >
        <div className="flex items-center gap-3 min-w-0">
          <Avatar className="h-9 w-9 border border-border">
            <AvatarImage src={member.foto_perfil || undefined} alt={member.nome} />
            <AvatarFallback className="text-[10px] bg-primary/10 text-primary font-bold">
              {getInitials(member.nome)}
            </AvatarFallback>
          </Avatar>
          <div className="min-w-0">
            <p className="text-sm font-medium truncate">{member.nome}</p>
            <p className="text-[11px] text-muted-foreground truncate">{member.email}</p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <Badge variant="secondary" className="text-[10px]">{member.papel || member.cargo || "Member"}</Badge>
          {tasks.length > 0 && (
            <Badge variant="outline" className="text-[10px] gap-0.5">
              <Briefcase className="h-2.5 w-2.5" /> {tasks.length}
            </Badge>
          )}
          {tasks.length > 0 && (
            expanded
              ? <ChevronUp className="h-3.5 w-3.5 text-muted-foreground" />
              : <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
          )}
          {canEdit && (
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7 text-destructive hover:text-destructive"
              onClick={(e) => { e.stopPropagation(); onRemove(member); }}
            >
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          )}
        </div>
      </div>

      {/* Expanded tasks */}
      {expanded && tasks.length > 0 && (
        <div className="border-t bg-muted/20 px-3 py-2 space-y-1.5">
          <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">Assigned Tasks</p>
          {tasks.map(t => (
            <div key={t.id} className="flex items-center gap-2 text-xs">
              <div className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: t.deliverableColor || "hsl(var(--primary))" }} />
              <span className="truncate flex-1">{t.name}</span>
              <Badge variant="outline" className={`text-[9px] ${
                t.status === "completed"
                  ? "bg-green-50 text-green-700 dark:bg-green-900/30 dark:text-green-400"
                  : t.status === "in_progress"
                  ? "bg-primary/10 text-primary"
                  : ""
              }`}>{t.status}</Badge>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ─── Main Component ───
export function ProjectTeamManager({ projectId, teamMembers, deliverables, canEdit, onRefresh }: ProjectTeamManagerProps) {
  const [showAddDialog, setShowAddDialog] = useState(false);
  const [memberToRemove, setMemberToRemove] = useState<TeamMember | null>(null);
  const [isRemoving, setIsRemoving] = useState(false);

  const existingEmails = useMemo(() => teamMembers.map(m => m.email), [teamMembers]);

  const handleRemove = useCallback(async () => {
    if (!memberToRemove) return;
    setIsRemoving(true);
    try {
      const { error } = await secureClient
        .from("project_team_members")
        .eq("id", memberToRemove.id)
        .delete();

      if (error) throw error;
      toast.success(`${memberToRemove.nome} removed from team`);
      onRefresh();
    } catch (err: any) {
      console.error("Error removing team member:", err);
      toast.error("Failed to remove team member");
    }
    setIsRemoving(false);
    setMemberToRemove(null);
  }, [memberToRemove, onRefresh]);

  return (
    <div className="rounded-xl border border-border bg-card p-4 space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <h4 className="font-semibold flex items-center gap-2">
            <Users className="h-4 w-4 text-primary" /> Allocated Team
          </h4>
          <p className="text-[11px] text-muted-foreground">Members integrated into the project</p>
        </div>
        {canEdit && (
          <Button
            variant="outline"
            size="sm"
            className="gap-1.5 h-8"
            onClick={() => setShowAddDialog(true)}
          >
            <Plus className="h-3.5 w-3.5" /> Add
          </Button>
        )}
      </div>

      {teamMembers.length === 0 ? (
        <div className="text-center py-6 text-muted-foreground text-sm border border-dashed rounded-lg">
          <Users className="h-6 w-6 mx-auto mb-1.5 opacity-50" />
          <p>No team members yet.</p>
        </div>
      ) : (
        <div className="space-y-2">
          {teamMembers.map(member => (
            <MemberRow
              key={member.id}
              member={member}
              tasks={getTasksForMember(member, deliverables)}
              canEdit={canEdit}
              onRemove={setMemberToRemove}
            />
          ))}
        </div>
      )}

      {/* Add Member Dialog */}
      <AddMemberDialog
        open={showAddDialog}
        onOpenChange={setShowAddDialog}
        projectId={projectId}
        existingEmails={existingEmails}
        onAdded={onRefresh}
      />

      {/* Remove Confirmation */}
      <AlertDialog open={!!memberToRemove} onOpenChange={(o) => { if (!o) setMemberToRemove(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove team member?</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to remove <strong>{memberToRemove?.nome}</strong> from this project?
              This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isRemoving}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleRemove}
              disabled={isRemoving}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {isRemoving ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
              Remove
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
