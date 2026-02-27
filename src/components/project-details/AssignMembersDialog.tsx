import React, { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { secureClient } from "@/lib/secureClient";
import { toast } from "sonner";
import { Search, Loader2, UserPlus } from "lucide-react";

interface AssignMembersDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  targetType: "deliverable" | "task";
  targetId: string;
  targetName: string;
  teamMembers: any[];
  currentAssigneeIds: string[];
  onRefresh: () => void;
}

export function AssignMembersDialog({
  open, onOpenChange, targetType, targetId, targetName,
  teamMembers, currentAssigneeIds, onRefresh
}: AssignMembersDialogProps) {
  const [search, setSearch] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setSelectedIds([...currentAssigneeIds]);
      setSearch("");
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
            <p className="text-sm text-muted-foreground text-center py-6">No members found</p>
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
      </DialogContent>
    </Dialog>
  );
}
