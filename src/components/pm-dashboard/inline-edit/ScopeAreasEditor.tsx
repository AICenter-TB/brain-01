import { useState, useEffect } from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Pencil, Check, X, Plus } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";

interface ScopeArea {
  id: string;
  area: string;
}

interface ScopeAreasEditorProps {
  projectId: string;
  scopeAreas: ScopeArea[];
  canEdit: boolean;
}

export function ScopeAreasEditor({ projectId, scopeAreas, canEdit }: ScopeAreasEditorProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [editedAreas, setEditedAreas] = useState<ScopeArea[]>(scopeAreas);
  const [newArea, setNewArea] = useState("");
  const queryClient = useQueryClient();

  useEffect(() => {
    setEditedAreas(scopeAreas);
  }, [scopeAreas]);

  const handleAddArea = () => {
    if (!newArea.trim()) return;
    setEditedAreas([...editedAreas, { id: `new-${Date.now()}`, area: newArea.trim() }]);
    setNewArea("");
  };

  const handleRemoveArea = (id: string) => {
    setEditedAreas(editedAreas.filter(a => a.id !== id));
  };

  const handleSave = async () => {
    setIsSaving(true);
    try {
      // Delete existing scope areas
      await supabase
        .from('project_scope_areas')
        .delete()
        .eq('project_id', projectId);

      // Insert new scope areas
      if (editedAreas.length > 0) {
        const { error } = await supabase
          .from('project_scope_areas')
          .insert(editedAreas.map(a => ({
            project_id: projectId,
            area: a.area
          })));

        if (error) throw error;
      }

      toast.success('Scope areas updated successfully');
      queryClient.invalidateQueries({ queryKey: ['project-details', projectId] });
      setIsEditing(false);
    } catch (error) {
      console.error('Error updating scope areas:', error);
      toast.error('Failed to update scope areas');
    } finally {
      setIsSaving(false);
    }
  };

  const handleCancel = () => {
    setEditedAreas(scopeAreas);
    setNewArea("");
    setIsEditing(false);
  };

  if (!scopeAreas.length && !isEditing && !canEdit) {
    return null;
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-semibold">Scope Areas</h3>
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
            {editedAreas.map((a) => (
              <Badge key={a.id} variant="outline" className="flex items-center gap-1 pr-1">
                {a.area}
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-4 w-4 hover:bg-destructive/20"
                  onClick={() => handleRemoveArea(a.id)}
                >
                  <X className="h-3 w-3" />
                </Button>
              </Badge>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <Input
              value={newArea}
              onChange={(e) => setNewArea(e.target.value)}
              placeholder="Add new scope area..."
              className="flex-1"
              onKeyDown={(e) => e.key === 'Enter' && handleAddArea()}
            />
            <Button
              variant="outline"
              size="icon"
              className="h-8 w-8"
              onClick={handleAddArea}
              disabled={!newArea.trim()}
            >
              <Plus className="h-4 w-4" />
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          {scopeAreas.map((area) => (
            <Badge key={area.id} variant="outline">
              {area.area}
            </Badge>
          ))}
        </div>
      )}
    </div>
  );
}
