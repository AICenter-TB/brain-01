import { useState, useEffect } from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Pencil, Check, X, Plus, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";

interface Priority {
  id: string;
  prioridade: string;
}

interface PrioritiesEditorProps {
  projectId: string;
  priorities: Priority[];
  canEdit: boolean;
}

export function PrioritiesEditor({ projectId, priorities, canEdit }: PrioritiesEditorProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [editedPriorities, setEditedPriorities] = useState<Priority[]>(priorities);
  const [newPriority, setNewPriority] = useState("");
  const queryClient = useQueryClient();

  useEffect(() => {
    setEditedPriorities(priorities);
  }, [priorities]);

  const handleAddPriority = () => {
    if (!newPriority.trim()) return;
    setEditedPriorities([...editedPriorities, { id: `new-${Date.now()}`, prioridade: newPriority.trim() }]);
    setNewPriority("");
  };

  const handleRemovePriority = (id: string) => {
    setEditedPriorities(editedPriorities.filter(p => p.id !== id));
  };

  const handleSave = async () => {
    setIsSaving(true);
    try {
      // Delete existing priorities
      await supabase
        .from('project_priorities')
        .delete()
        .eq('project_id', projectId);

      // Insert new priorities
      if (editedPriorities.length > 0) {
        const { error } = await supabase
          .from('project_priorities')
          .insert(editedPriorities.map(p => ({
            project_id: projectId,
            prioridade: p.prioridade
          })));

        if (error) throw error;
      }

      toast.success('Priorities updated successfully');
      queryClient.invalidateQueries({ queryKey: ['project-details', projectId] });
      setIsEditing(false);
    } catch (error) {
      console.error('Error updating priorities:', error);
      toast.error('Failed to update priorities');
    } finally {
      setIsSaving(false);
    }
  };

  const handleCancel = () => {
    setEditedPriorities(priorities);
    setNewPriority("");
    setIsEditing(false);
  };

  if (!priorities.length && !isEditing && !canEdit) {
    return null;
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-semibold">Priorities</h3>
        {canEdit && (
          <div className="flex items-center gap-1">
            {isEditing ? (
              <>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7"
                  onClick={handleCancel}
                  disabled={isSaving}
                >
                  <X className="h-4 w-4" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7 text-green-600 hover:text-green-700"
                  onClick={handleSave}
                  disabled={isSaving}
                >
                  <Check className="h-4 w-4" />
                </Button>
              </>
            ) : (
              <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7"
                onClick={() => setIsEditing(true)}
              >
                <Pencil className="h-3.5 w-3.5" />
              </Button>
            )}
          </div>
        )}
      </div>

      {isEditing ? (
        <div className="space-y-3 p-4 border rounded-lg bg-muted/30">
          <div className="flex flex-wrap gap-2">
            {editedPriorities.map((p) => (
              <Badge key={p.id} variant="secondary" className="flex items-center gap-1 pr-1">
                {p.prioridade}
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-4 w-4 hover:bg-destructive/20"
                  onClick={() => handleRemovePriority(p.id)}
                >
                  <X className="h-3 w-3" />
                </Button>
              </Badge>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <Input
              value={newPriority}
              onChange={(e) => setNewPriority(e.target.value)}
              placeholder="Add new priority..."
              className="flex-1"
              onKeyDown={(e) => e.key === 'Enter' && handleAddPriority()}
            />
            <Button
              variant="outline"
              size="icon"
              className="h-8 w-8"
              onClick={handleAddPriority}
              disabled={!newPriority.trim()}
            >
              <Plus className="h-4 w-4" />
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          {priorities.map((priority) => (
            <Badge key={priority.id} variant="secondary">
              {priority.prioridade}
            </Badge>
          ))}
        </div>
      )}
    </div>
  );
}
