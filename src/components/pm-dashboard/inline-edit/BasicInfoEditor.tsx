import { useState, useEffect } from "react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Pencil, Check, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import { useClients } from "@/hooks/useClients";
import { useProjectTypes } from "@/hooks/useProjectTypes";
import { format } from "date-fns";

interface BasicInfoEditorProps {
  project: {
    id: string;
    nome: string;
    descricao?: string | null;
    cliente?: string | null;
    tipo_projeto?: string | null;
    status: string;
    created_at: string;
  };
  canEdit: boolean;
}

export function BasicInfoEditor({ project, canEdit }: BasicInfoEditorProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const queryClient = useQueryClient();
  const { clients } = useClients();
  const { projectTypes } = useProjectTypes();
  
  const [formData, setFormData] = useState({
    nome: project.nome || '',
    descricao: project.descricao || '',
    cliente: project.cliente || '',
    tipo_projeto: project.tipo_projeto || '',
    status: project.status || 'active'
  });

  useEffect(() => {
    setFormData({
      nome: project.nome || '',
      descricao: project.descricao || '',
      cliente: project.cliente || '',
      tipo_projeto: project.tipo_projeto || '',
      status: project.status || 'active'
    });
  }, [project]);

  const handleSave = async () => {
    if (!formData.nome.trim()) {
      toast.error('Project name is required');
      return;
    }

    setIsSaving(true);
    try {
      const { error } = await supabase
        .from('projects')
        .update({
          nome: formData.nome.trim(),
          descricao: formData.descricao.trim() || null,
          cliente: formData.cliente || null,
          tipo_projeto: formData.tipo_projeto || null,
          status: formData.status
        })
        .eq('id', project.id);

      if (error) throw error;

      toast.success('Project updated successfully');
      queryClient.invalidateQueries({ queryKey: ['project-details', project.id] });
      queryClient.invalidateQueries({ queryKey: ['projects'] });
      setIsEditing(false);
    } catch (error) {
      console.error('Error updating project:', error);
      toast.error('Failed to update project');
    } finally {
      setIsSaving(false);
    }
  };

  const handleCancel = () => {
    setFormData({
      nome: project.nome || '',
      descricao: project.descricao || '',
      cliente: project.cliente || '',
      tipo_projeto: project.tipo_projeto || '',
      status: project.status || 'active'
    });
    setIsEditing(false);
  };

  if (isEditing) {
    return (
      <div className="space-y-4 p-4 border rounded-lg bg-muted/30">
        <div className="flex items-center justify-between mb-2">
          <h4 className="font-medium">Edit Project Info</h4>
          <div className="flex items-center gap-1">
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
          </div>
        </div>

        <div className="space-y-2">
          <Label>Project Name *</Label>
          <Input
            value={formData.nome}
            onChange={(e) => setFormData(prev => ({ ...prev, nome: e.target.value }))}
            placeholder="Enter project name"
          />
        </div>

        <div className="space-y-2">
          <Label>Description</Label>
          <Textarea
            value={formData.descricao}
            onChange={(e) => setFormData(prev => ({ ...prev, descricao: e.target.value }))}
            placeholder="Enter project description"
            rows={2}
          />
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label>Client</Label>
            <Select
              value={formData.cliente}
              onValueChange={(value) => setFormData(prev => ({ ...prev, cliente: value }))}
            >
              <SelectTrigger>
                <SelectValue placeholder="Select client" />
              </SelectTrigger>
              <SelectContent>
                {clients.map((client) => (
                  <SelectItem key={client.id} value={client.name}>
                    {client.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label>Project Type</Label>
            <Select
              value={formData.tipo_projeto}
              onValueChange={(value) => setFormData(prev => ({ ...prev, tipo_projeto: value }))}
            >
              <SelectTrigger>
                <SelectValue placeholder="Select type" />
              </SelectTrigger>
              <SelectContent>
                {projectTypes.map((type) => (
                  <SelectItem key={type.id} value={type.name}>
                    {type.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="space-y-2">
          <Label>Status</Label>
          <Select
            value={formData.status}
            onValueChange={(value) => setFormData(prev => ({ ...prev, status: value }))}
          >
            <SelectTrigger>
              <SelectValue placeholder="Select status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="draft">Draft</SelectItem>
              <SelectItem value="active">Active</SelectItem>
              <SelectItem value="in_progress">In Progress</SelectItem>
              <SelectItem value="completed">Completed</SelectItem>
              <SelectItem value="cancelled">Cancelled</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-1">
          <p className="text-sm text-muted-foreground">Client</p>
          <div className="flex items-center gap-2">
            <p className="font-medium">{project.cliente || 'Not specified'}</p>
            {canEdit && (
              <Button
                variant="ghost"
                size="icon"
                className="h-6 w-6"
                onClick={() => setIsEditing(true)}
              >
                <Pencil className="h-3 w-3" />
              </Button>
            )}
          </div>
        </div>
        <div className="space-y-1">
          <p className="text-sm text-muted-foreground">Type</p>
          <p className="font-medium">{project.tipo_projeto || 'Not specified'}</p>
        </div>
        <div className="space-y-1">
          <p className="text-sm text-muted-foreground">Status</p>
          <Badge variant={
            project.status === 'completed' ? 'default' :
            project.status === 'active' || project.status === 'in_progress' ? 'secondary' :
            'destructive'
          }>
            {project.status || 'Unknown'}
          </Badge>
        </div>
        <div className="space-y-1">
          <p className="text-sm text-muted-foreground">Created</p>
          <p className="text-sm">{project.created_at ? format(new Date(project.created_at), 'PPP') : 'N/A'}</p>
        </div>
      </div>

      {project.descricao && (
        <div className="space-y-1">
          <p className="text-sm text-muted-foreground">Description</p>
          <p className="text-sm">{project.descricao}</p>
        </div>
      )}
    </div>
  );
}
