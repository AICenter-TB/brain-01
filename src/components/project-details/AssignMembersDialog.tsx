import React, { useState, useEffect, useCallback } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { secureClient } from "@/lib/secureClient";
import { toast } from "sonner";
import { Search, Loader2, UserPlus, Plus } from "lucide-react";

interface AssignMembersDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  targetType: "deliverable" | "task";
  targetId: string;
  targetName: string;
  projectId?: string;
  teamMembers: any[];
  currentAssigneeIds: string[];
  onRefresh: () => void;
}

export function AssignMembersDialog({
  open, onOpenChange, targetType, targetId, targetName,
  projectId, teamMembers, currentAssigneeIds, onRefresh
}: AssignMembersDialogProps) {
  const [search, setSearch] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  // State for adding new members from global directory
  const [showAddNew, setShowAddNew] = useState(false);
  const [globalSearch, setGlobalSearch] = useState("");
  const [globalResults, setGlobalResults] = useState<any[]>([]);
  const [isSearchingGlobal, setIsSearchingGlobal] = useState(false);
  const [isAddingMember, setIsAddingMember] = useState(false);

  useEffect(() => {
    if (open) {
      setSelectedIds([...currentAssigneeIds]);
      setSearch("");
      setShowAddNew(false);
      setGlobalSearch("");
      setGlobalResults([]);
    }
  }, [open, currentAssigneeIds]);

  const filteredMembers = teamMembers.filter((m: any) => {
    const term = search.toLowerCase();
    return (m.nome || m.display_name || m.email || "").toLowerCase().includes(term);
  });

  const toggleMember = (memberId: string) => {
    setSelectedIds(prev =>
      prev.includes(memberId) ? prev.filter(id => id !== memberId) : [...prev, memberId]
    );
  };

  // Search global profiles directory
  const handleGlobalSearch = useCallback(async (query: string) => {
    setGlobalSearch(query);
    if (query.length < 2) { setGlobalResults([]); return; }

    setIsSearchingGlobal(true);
    try {
      const existingEmails = teamMembers.map((m: any) => m.email);
      const { data, error } = await secureClient
        .from("profiles")
        .select("id, display_name, email, cargo, foto_perfil")
        .ilike("display_name", `%${query}%`)
        .not("display_name", "is", null)
        .not("email", "is", null)
        .limit(10)
        .execute();

      if (!error && data) {
        setGlobalResults(data.filter((p: any) => !existingEmails.includes(p.email)));
      }
    } catch { /* silent */ }
    setIsSearchingGlobal(false);
  }, [teamMembers]);

  // Add a user from global directory to the project team
  const handleAddToTeam = useCallback(async (profile: any) => {
    if (!projectId) return;
    setIsAddingMember(true);
    try {
      const { error } = await secureClient
        .from("project_team_members")
        .insert({
          project_id: projectId,
          nome: profile.display_name,
          email: profile.email,
          cargo: profile.cargo || "",
          papel: "Specialist",
        });

      if (error) throw error;
      toast.success(`${profile.display_name} added to project team`);
      // Auto-select this new member
      setSelectedIds(prev => [...prev, profile.id]);
      setShowAddNew(false);
      setGlobalSearch("");
      setGlobalResults([]);
      // Refresh parent to update teamMembers list
      onRefresh();
    } catch (err: any) {
      console.error("Error adding team member:", err);
      toast.error("Failed to add team member");
    }
    setIsAddingMember(false);
  }, [projectId, onRefresh]);

  const handleSave = async () => {
    setSaving(true);
    try {
      const table = targetType === "deliverable"
        ? "project_deliverable_assignees"
        : "project_task_assignees";
      const idColumn = targetType === "deliverable" ? "deliverable_id" : "task_id";

      // Remove all current assignees
      const deleteResult = await secureClient
        .from(table)
        .eq(idColumn, targetId)
        .delete();

      if (deleteResult.error) throw deleteResult.error;

      // Insert new assignees
      if (selectedIds.length > 0) {
        const rows = selectedIds.map(userId => ({
          [idColumn]: targetId,
          user_id: userId,
        }));

        const insertResult = await secureClient
          .from(table)
          .insert(rows);
        const insertError = insertResult.error;

        if (insertError) throw insertError;
      }

      // Also update legacy assignee_id on task if it's a task
      if (targetType === "task") {
        await secureClient
          .from("project_tasks")
          .eq("id", targetId)
          .update({ assignee_id: selectedIds[0] || null });
      }

      toast.success("Members updated successfully");
      onRefresh();
      onOpenChange(false);
    } catch (err) {
      console.error("Error updating assignees:", err);
      toast.error("Failed to update members");
    } finally {
      setSaving(false);
    }
  };

  const getInitials = (name: string) =>
    (name || "?").split(" ").map(n => n[0]).join("").slice(0, 2).toUpperCase();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md max-h-[80vh] flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <UserPlus className="h-5 w-5 text-primary" />
            Assign Members
          </DialogTitle>
          <p className="text-sm text-muted-foreground mt-1 line-clamp-1">{targetName}</p>
        </DialogHeader>

        {!showAddNew ? (
          <>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search members..."
                value={search}
                onChange={e => setSearch(e.target.value)}
                className="pl-9"
              />
            </div>

            <div className="flex-1 overflow-y-auto space-y-1 min-h-[200px] max-h-[400px]">
              {filteredMembers.length === 0 ? (
                <div className="text-center py-6">
                  <p className="text-sm text-muted-foreground mb-3">
                    {teamMembers.length === 0
                      ? "No team members in this project yet."
                      : "No members match your search."}
                  </p>
                  {projectId && (
                    <Button
                      variant="outline"
                      size="sm"
                      className="gap-1.5"
                      onClick={() => setShowAddNew(true)}
                    >
                      <Plus className="h-3.5 w-3.5" /> Add from directory
                    </Button>
                  )}
                </div>
              ) : (
                filteredMembers.map((m: any) => {
                  const memberId = m.profile_id || m.id || m.email;
                  const isSelected = selectedIds.includes(memberId);
                  const displayName = m.nome || m.display_name || m.email;
                  return (
                    <button
                      key={memberId}
                      onClick={() => toggleMember(memberId)}
                      className={`w-full flex items-center gap-3 p-3 rounded-lg transition-colors text-left ${
                        isSelected ? "bg-primary/10 border border-primary/20" : "hover:bg-muted border border-transparent"
                      }`}
                    >
                      <Checkbox checked={isSelected} className="pointer-events-none" />
                      <Avatar className="h-8 w-8">
                        <AvatarImage src={m.foto_perfil} alt={displayName} />
                        <AvatarFallback className="text-xs bg-primary/10 text-primary">
                          {getInitials(displayName)}
                        </AvatarFallback>
                      </Avatar>
                      <div className="min-w-0">
                        <p className="text-sm font-medium truncate">{displayName}</p>
                        {m.cargo && <p className="text-xs text-muted-foreground truncate">{m.cargo}</p>}
                      </div>
                    </button>
                  );
                })
              )}
            </div>

            {/* Always show the "Add from directory" link when team has members */}
            {teamMembers.length > 0 && projectId && (
              <button
                onClick={() => setShowAddNew(true)}
                className="text-xs text-primary hover:underline flex items-center gap-1 mx-auto"
              >
                <Plus className="h-3 w-3" /> Add new member from directory
              </button>
            )}

            <DialogFooter>
              <div className="flex items-center justify-between w-full">
                <span className="text-xs text-muted-foreground">
                  {selectedIds.length} member{selectedIds.length !== 1 ? "s" : ""} selected
                </span>
                <div className="flex gap-2">
                  <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
                    Cancel
                  </Button>
                  <Button onClick={handleSave} disabled={saving}>
                    {saving ? <Loader2 className="h-4 w-4 animate-spin mr-1" /> : null}
                    Save
                  </Button>
                </div>
              </div>
            </DialogFooter>
          </>
        ) : (
          /* Add from global directory view */
          <>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search by name in directory..."
                value={globalSearch}
                onChange={e => handleGlobalSearch(e.target.value)}
                className="pl-9"
                autoFocus
              />
            </div>

            <div className="flex-1 overflow-y-auto space-y-1.5 min-h-[200px] max-h-[400px]">
              {isSearchingGlobal && (
                <div className="flex items-center justify-center py-6">
                  <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
                </div>
              )}
              {!isSearchingGlobal && globalResults.length === 0 && globalSearch.length >= 2 && (
                <p className="text-center text-sm text-muted-foreground py-6">No users found.</p>
              )}
              {!isSearchingGlobal && globalSearch.length < 2 && (
                <p className="text-center text-sm text-muted-foreground py-6">Type at least 2 characters to search.</p>
              )}
              {globalResults.map((profile) => (
                <button
                  key={profile.id}
                  className="w-full flex items-center gap-3 p-3 rounded-lg border border-border hover:border-primary hover:bg-primary/5 transition-colors text-left"
                  onClick={() => handleAddToTeam(profile)}
                  disabled={isAddingMember}
                >
                  <Avatar className="h-9 w-9 border border-border">
                    <AvatarImage src={profile.foto_perfil || undefined} />
                    <AvatarFallback className="text-[10px] bg-primary/10 text-primary font-bold">
                      {getInitials(profile.display_name)}
                    </AvatarFallback>
                  </Avatar>
                  <div className="flex-1 min-w-0">
                    <p className="font-medium text-sm truncate">{profile.display_name}</p>
                    <p className="text-xs text-muted-foreground truncate">{profile.email}</p>
                  </div>
                  {profile.cargo && (
                    <Badge variant="secondary" className="text-[10px] shrink-0">{profile.cargo}</Badge>
                  )}
                  {isAddingMember ? (
                    <Loader2 className="h-4 w-4 animate-spin text-muted-foreground shrink-0" />
                  ) : (
                    <Plus className="h-4 w-4 text-primary shrink-0" />
                  )}
                </button>
              ))}
            </div>

            <DialogFooter>
              <Button variant="outline" onClick={() => setShowAddNew(false)}>
                ← Back to team list
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
