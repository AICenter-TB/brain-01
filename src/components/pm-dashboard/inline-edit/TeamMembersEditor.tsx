import { useState, useEffect } from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Users, Pencil, Check, X, Plus, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";

interface TeamMember {
  id: string;
  nome: string;
  email: string;
  cargo: string;
  papel: string;
}

interface TeamMembersEditorProps {
  projectId: string;
  teamMembers: TeamMember[];
  canEdit: boolean;
}

export function TeamMembersEditor({ projectId, teamMembers, canEdit }: TeamMembersEditorProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [editedMembers, setEditedMembers] = useState<TeamMember[]>(teamMembers);
  const [newMember, setNewMember] = useState<Omit<TeamMember, 'id'>>({
    nome: '',
    email: '',
    cargo: '',
    papel: ''
  });
  const queryClient = useQueryClient();

  useEffect(() => {
    setEditedMembers(teamMembers);
  }, [teamMembers]);

  const handleAddMember = () => {
    if (!newMember.nome.trim() || !newMember.email.trim()) {
      toast.error('Name and email are required');
      return;
    }
    setEditedMembers([...editedMembers, { 
      id: `new-${Date.now()}`, 
      ...newMember 
    }]);
    setNewMember({ nome: '', email: '', cargo: '', papel: '' });
  };

  const handleRemoveMember = (id: string) => {
    setEditedMembers(editedMembers.filter(m => m.id !== id));
  };

  const handleUpdateMember = (id: string, field: keyof TeamMember, value: string) => {
    setEditedMembers(editedMembers.map(m => 
      m.id === id ? { ...m, [field]: value } : m
    ));
  };

  const handleSave = async () => {
    setIsSaving(true);
    try {
      // Delete existing team members
      await supabase
        .from('project_team_members')
        .delete()
        .eq('project_id', projectId);

      // Insert new team members
      if (editedMembers.length > 0) {
        const { error } = await supabase
          .from('project_team_members')
          .insert(editedMembers.map(m => ({
            project_id: projectId,
            nome: m.nome,
            email: m.email,
            cargo: m.cargo,
            papel: m.papel
          })));

        if (error) throw error;
      }

      toast.success('Team members updated successfully');
      queryClient.invalidateQueries({ queryKey: ['project-details', projectId] });
      setIsEditing(false);
    } catch (error) {
      console.error('Error updating team members:', error);
      toast.error('Failed to update team members');
    } finally {
      setIsSaving(false);
    }
  };

  const handleCancel = () => {
    setEditedMembers(teamMembers);
    setNewMember({ nome: '', email: '', cargo: '', papel: '' });
    setIsEditing(false);
  };

  if (!teamMembers.length && !isEditing && !canEdit) {
    return null;
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-semibold flex items-center gap-2">
          <Users className="h-5 w-5" />
          Team Members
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
        <div className="space-y-4 p-4 border rounded-lg bg-muted/30">
          {editedMembers.map((member) => (
            <div key={member.id} className="grid grid-cols-2 gap-2 p-3 border rounded-lg bg-background">
              <div className="space-y-1">
                <Label className="text-xs">Name</Label>
                <Input
                  value={member.nome}
                  onChange={(e) => handleUpdateMember(member.id, 'nome', e.target.value)}
                  placeholder="Name"
                  className="h-8"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Email</Label>
                <Input
                  value={member.email}
                  onChange={(e) => handleUpdateMember(member.id, 'email', e.target.value)}
                  placeholder="Email"
                  className="h-8"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Position</Label>
                <Input
                  value={member.cargo}
                  onChange={(e) => handleUpdateMember(member.id, 'cargo', e.target.value)}
                  placeholder="Position"
                  className="h-8"
                />
              </div>
              <div className="space-y-1 relative">
                <Label className="text-xs">Role</Label>
                <div className="flex gap-1">
                  <Input
                    value={member.papel}
                    onChange={(e) => handleUpdateMember(member.id, 'papel', e.target.value)}
                    placeholder="Role"
                    className="h-8"
                  />
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 text-destructive hover:text-destructive flex-shrink-0"
                    onClick={() => handleRemoveMember(member.id)}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            </div>
          ))}
          
          {/* Add new member form */}
          <div className="grid grid-cols-2 gap-2 p-3 border border-dashed rounded-lg">
            <Input
              value={newMember.nome}
              onChange={(e) => setNewMember(prev => ({ ...prev, nome: e.target.value }))}
              placeholder="Name *"
              className="h-8"
            />
            <Input
              value={newMember.email}
              onChange={(e) => setNewMember(prev => ({ ...prev, email: e.target.value }))}
              placeholder="Email *"
              className="h-8"
            />
            <Input
              value={newMember.cargo}
              onChange={(e) => setNewMember(prev => ({ ...prev, cargo: e.target.value }))}
              placeholder="Position"
              className="h-8"
            />
            <div className="flex gap-1">
              <Input
                value={newMember.papel}
                onChange={(e) => setNewMember(prev => ({ ...prev, papel: e.target.value }))}
                placeholder="Role"
                className="h-8"
              />
              <Button
                variant="outline"
                size="icon"
                className="h-8 w-8 flex-shrink-0"
                onClick={handleAddMember}
                disabled={!newMember.nome.trim() || !newMember.email.trim()}
              >
                <Plus className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          {teamMembers.map((member) => (
            <div key={member.id} className="flex items-center justify-between p-3 border rounded-lg">
              <div>
                <p className="font-medium">{member.nome}</p>
                <p className="text-sm text-muted-foreground">{member.email}</p>
              </div>
              <div className="text-right">
                <p className="text-sm font-medium">{member.cargo}</p>
                <p className="text-xs text-muted-foreground">{member.papel}</p>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
