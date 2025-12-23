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
import { Calendar, Pencil } from "lucide-react";
import { format } from "date-fns";

interface StageEditModalProps {
  open: boolean;
  onClose: () => void;
  stage: {
    id: string;
    nome: string;
    descricao?: string | null;
    status?: string | null;
    inicio: string;
    fim_previsto: string;
    responsavel_email?: string | null;
  } | null;
  projectId: string;
}

export function StageEditModal({ open, onClose, stage, projectId }: StageEditModalProps) {
  const queryClient = useQueryClient();
  
  const [formData, setFormData] = useState({
    nome: '',
    descricao: '',
    status: 'in_progress',
    inicio: '',
    fim_previsto: '',
    responsavel_email: ''
  });
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (stage) {
      setFormData({
        nome: stage.nome || '',
        descricao: stage.descricao || '',
        status: stage.status || 'in_progress',
        inicio: stage.inicio || '',
        fim_previsto: stage.fim_previsto || '',
        responsavel_email: stage.responsavel_email || ''
      });
    }
  }, [stage]);

  const handleSave = async () => {
    if (!stage?.id) return;
    
    if (!formData.nome.trim()) {
      toast.error('Stage name is required');
      return;
    }

    if (!formData.inicio || !formData.fim_previsto) {
      toast.error('Start and end dates are required');
      return;
    }

    setIsSaving(true);
    try {
      const { error } = await supabase
        .from('project_stages')
        .update({
          nome: formData.nome.trim(),
          descricao: formData.descricao.trim() || null,
          status: formData.status,
          inicio: formData.inicio,
          fim_previsto: formData.fim_previsto,
          responsavel_email: formData.responsavel_email.trim() || null
        })
        .eq('id', stage.id);

      if (error) throw error;

      toast.success('Stage updated successfully');
      queryClient.invalidateQueries({ queryKey: ['project-details', projectId] });
      queryClient.invalidateQueries({ queryKey: ['projects'] });
      onClose();
    } catch (error) {
      console.error('Error updating stage:', error);
      toast.error('Failed to update stage');
    } finally {
      setIsSaving(false);
    }
  };

  if (!stage) return null;

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-[600px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Pencil className="h-5 w-5 text-primary" />
            Edit Stage
          </DialogTitle>
          <DialogDescription>
            Update stage information below.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-4">
          <div className="space-y-2">
            <Label htmlFor="nome">Stage Name *</Label>
            <Input
              id="nome"
              value={formData.nome}
              onChange={(e) => setFormData(prev => ({ ...prev, nome: e.target.value }))}
              placeholder="Enter stage name"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="descricao">Description</Label>
            <Textarea
              id="descricao"
              value={formData.descricao}
              onChange={(e) => setFormData(prev => ({ ...prev, descricao: e.target.value }))}
              placeholder="Enter stage description"
              rows={3}
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="inicio">Start Date *</Label>
              <Input
                id="inicio"
                type="date"
                value={formData.inicio}
                onChange={(e) => setFormData(prev => ({ ...prev, inicio: e.target.value }))}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="fim_previsto">End Date *</Label>
              <Input
                id="fim_previsto"
                type="date"
                value={formData.fim_previsto}
                onChange={(e) => setFormData(prev => ({ ...prev, fim_previsto: e.target.value }))}
              />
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
                <SelectItem value="pending">Pending</SelectItem>
                <SelectItem value="in_progress">In Progress</SelectItem>
                <SelectItem value="completed">Completed</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label htmlFor="responsavel_email">Responsible Email</Label>
            <Input
              id="responsavel_email"
              type="email"
              value={formData.responsavel_email}
              onChange={(e) => setFormData(prev => ({ ...prev, responsavel_email: e.target.value }))}
              placeholder="Enter responsible email"
            />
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
