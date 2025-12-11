import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import { Pencil } from "lucide-react";
import { useClients } from "@/hooks/useClients";
import { useProjectTypes } from "@/hooks/useProjectTypes";

interface ProjectEditModalProps {
  open: boolean;
  onClose: () => void;
  project: {
    id: string;
    nome: string;
    descricao?: string | null;
    cliente?: string | null;
    tipo_projeto?: string | null;
    status: string;
  } | null;
}

export function ProjectEditModal({ open, onClose, project }: ProjectEditModalProps) {
  const queryClient = useQueryClient();
  const { clients } = useClients();
  const { projectTypes } = useProjectTypes();
  
  const [formData, setFormData] = useState({
    nome: '',
    descricao: '',
    cliente: '',
    tipo_projeto: '',
    status: 'active'
  });
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (project) {
      setFormData({
        nome: project.nome || '',
        descricao: project.descricao || '',
        cliente: project.cliente || '',
        tipo_projeto: project.tipo_projeto || '',
        status: project.status || 'active'
      });
    }
  }, [project]);

  const handleSave = async () => {
    if (!project?.id) return;
    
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
      onClose();
    } catch (error) {
      console.error('Error updating project:', error);
      toast.error('Failed to update project');
    } finally {
      setIsSaving(false);
    }
  };

  if (!project) return null;

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-[600px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Pencil className="h-5 w-5 text-primary" />
            Edit Project
          </DialogTitle>
          <DialogDescription>
            Update project information below.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-4">
          <div className="space-y-2">
            <Label htmlFor="nome">Project Name *</Label>
            <Input
              id="nome"
              value={formData.nome}
              onChange={(e) => setFormData(prev => ({ ...prev, nome: e.target.value }))}
              placeholder="Enter project name"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="descricao">Description</Label>
            <Textarea
              id="descricao"
              value={formData.descricao}
              onChange={(e) => setFormData(prev => ({ ...prev, descricao: e.target.value }))}
              placeholder="Enter project description"
              rows={3}
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="cliente">Client</Label>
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
              <Label htmlFor="tipo_projeto">Project Type</Label>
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
            <Label htmlFor="status">Status</Label>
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

          <div className="flex justify-end gap-2 pt-4">
            <Button
              variant="outline"
              onClick={onClose}
              disabled={isSaving}
            >
              Cancel
            </Button>
            <Button
              onClick={handleSave}
              disabled={isSaving}
            >
              {isSaving ? 'Saving...' : 'Save Changes'}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
