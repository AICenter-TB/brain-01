import { useState, useEffect } from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Target, Pencil, Check, X, Plus, Trash2, CheckCircle2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";

interface Objective {
  id: string;
  objetivo: string;
}

interface ObjectivesEditorProps {
  projectId: string;
  objectives: Objective[];
  canEdit: boolean;
}

export function ObjectivesEditor({ projectId, objectives, canEdit }: ObjectivesEditorProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [editedObjectives, setEditedObjectives] = useState<Objective[]>(objectives);
  const [newObjective, setNewObjective] = useState("");
  const queryClient = useQueryClient();

  useEffect(() => {
    setEditedObjectives(objectives);
  }, [objectives]);

  const handleAddObjective = () => {
    if (!newObjective.trim()) return;
    setEditedObjectives([...editedObjectives, { id: `new-${Date.now()}`, objetivo: newObjective.trim() }]);
    setNewObjective("");
  };

  const handleRemoveObjective = (id: string) => {
    setEditedObjectives(editedObjectives.filter(obj => obj.id !== id));
  };

  const handleUpdateObjective = (id: string, value: string) => {
    setEditedObjectives(editedObjectives.map(obj => 
      obj.id === id ? { ...obj, objetivo: value } : obj
    ));
  };

  const handleSave = async () => {
    setIsSaving(true);
    try {
      // Delete existing objectives
      await supabase
        .from('project_objectives')
        .delete()
        .eq('project_id', projectId);

      // Insert new objectives
      if (editedObjectives.length > 0) {
        const { error } = await supabase
          .from('project_objectives')
          .insert(editedObjectives.map(obj => ({
            project_id: projectId,
            objetivo: obj.objetivo
          })));

        if (error) throw error;
      }

      toast.success('Objectives updated successfully');
      queryClient.invalidateQueries({ queryKey: ['project-details', projectId] });
      setIsEditing(false);
    } catch (error) {
      console.error('Error updating objectives:', error);
      toast.error('Failed to update objectives');
    } finally {
      setIsSaving(false);
    }
  };

  const handleCancel = () => {
    setEditedObjectives(objectives);
    setNewObjective("");
    setIsEditing(false);
  };

  if (!objectives.length && !isEditing && !canEdit) {
    return null;
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-semibold flex items-center gap-2">
          <Target className="h-5 w-5" />
          Objectives
        </h3>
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
          {editedObjectives.map((obj) => (
            <div key={obj.id} className="flex items-center gap-2">
              <Input
                value={obj.objetivo}
                onChange={(e) => handleUpdateObjective(obj.id, e.target.value)}
                placeholder="Objective description"
                className="flex-1"
              />
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8 text-destructive hover:text-destructive"
                onClick={() => handleRemoveObjective(obj.id)}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          ))}
          <div className="flex items-center gap-2">
            <Input
              value={newObjective}
              onChange={(e) => setNewObjective(e.target.value)}
              placeholder="Add new objective..."
              className="flex-1"
              onKeyDown={(e) => e.key === 'Enter' && handleAddObjective()}
            />
            <Button
              variant="outline"
              size="icon"
              className="h-8 w-8"
              onClick={handleAddObjective}
              disabled={!newObjective.trim()}
            >
              <Plus className="h-4 w-4" />
            </Button>
          </div>
        </div>
      ) : (
        <ul className="space-y-2">
          {objectives.map((obj) => (
            <li key={obj.id} className="flex items-start gap-2 text-sm">
              <CheckCircle2 className="h-4 w-4 text-green-500 mt-0.5 flex-shrink-0" />
              <span>{obj.objetivo}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
