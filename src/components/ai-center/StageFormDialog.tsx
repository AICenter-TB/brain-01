import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";

interface Stage {
  id: string;
  name: string;
  description: string | null;
  category_id: string | null;
  order_index: number;
  estimated_duration: string | null;
  required_agents: string[];
  deliverables: string[] | null;
  status: string;
}

interface StageCategory {
  id: string;
  name: string;
}

interface StageFormDialogProps {
  isOpen: boolean;
  onClose: () => void;
  stage: Stage | null;
}

export function StageFormDialog({ isOpen, onClose, stage }: StageFormDialogProps) {
  const [formData, setFormData] = useState({
    name: '',
    description: '',
    category_id: '',
    order_index: 0,
    estimated_duration: '',
    required_agents: '',
    deliverables: '',
    status: 'active'
  });

  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: categories } = useQuery({
    queryKey: ['stage-categories'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('stage_categories')
        .select('id, name')
        .order('name');
      
      if (error) throw error;
      return data as StageCategory[];
    }
  });

  useEffect(() => {
    if (stage) {
      setFormData({
        name: stage.name,
        description: stage.description || '',
        category_id: stage.category_id || '',
        order_index: stage.order_index,
        estimated_duration: stage.estimated_duration || '',
        required_agents: stage.required_agents?.join(', ') || '',
        deliverables: stage.deliverables?.join(', ') || '',
        status: stage.status
      });
    } else {
      setFormData({
        name: '',
        description: '',
        category_id: '',
        order_index: 0,
        estimated_duration: '',
        required_agents: '',
        deliverables: '',
        status: 'active'
      });
    }
  }, [stage]);

  const mutation = useMutation({
    mutationFn: async (data: typeof formData) => {
      const stageData = {
        name: data.name,
        description: data.description || null,
        category_id: data.category_id || null,
        order_index: data.order_index,
        estimated_duration: data.estimated_duration || null,
        required_agents: data.required_agents.split(',').map(a => a.trim()).filter(Boolean),
        deliverables: data.deliverables.split(',').map(d => d.trim()).filter(Boolean),
        status: data.status
      };

      if (stage) {
        const { error } = await supabase
          .from('stages')
          .update(stageData)
          .eq('id', stage.id);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from('stages')
          .insert(stageData);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['stages'] });
      toast({
        title: stage ? "Etapa atualizada" : "Etapa criada",
        description: stage ? "Etapa foi atualizada com sucesso" : "Nova etapa foi criada com sucesso",
      });
      onClose();
    },
    onError: () => {
      toast({
        title: "Erro",
        description: "Erro ao salvar etapa",
        variant: "destructive",
      });
    }
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name) {
      toast({
        title: "Campo obrigatório",
        description: "Nome é obrigatório",
        variant: "destructive",
      });
      return;
    }
    mutation.mutate(formData);
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {stage ? 'Editar Etapa' : 'Nova Etapa'}
          </DialogTitle>
        </DialogHeader>
        
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label htmlFor="name">Nome *</Label>
              <Input
                id="name"
                value={formData.name}
                onChange={(e) => setFormData(prev => ({ ...prev, name: e.target.value }))}
                placeholder="Nome da etapa"
                required
              />
            </div>
            
            <div>
              <Label htmlFor="category">Categoria</Label>
              <Select 
                value={formData.category_id} 
                onValueChange={(value) => setFormData(prev => ({ ...prev, category_id: value }))}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Selecione uma categoria" />
                </SelectTrigger>
                <SelectContent>
                  {categories?.map(category => (
                    <SelectItem key={category.id} value={category.id}>
                      {category.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div>
            <Label htmlFor="description">Descrição</Label>
            <Textarea
              id="description"
              value={formData.description}
              onChange={(e) => setFormData(prev => ({ ...prev, description: e.target.value }))}
              placeholder="Descrição da etapa"
              rows={3}
            />
          </div>

          <div className="grid grid-cols-3 gap-4">
            <div>
              <Label htmlFor="order_index">Ordem</Label>
              <Input
                id="order_index"
                type="number"
                value={formData.order_index}
                onChange={(e) => setFormData(prev => ({ ...prev, order_index: parseInt(e.target.value) || 0 }))}
                placeholder="0"
              />
            </div>

            <div>
              <Label htmlFor="estimated_duration">Duração Estimada</Label>
              <Input
                id="estimated_duration"
                value={formData.estimated_duration}
                onChange={(e) => setFormData(prev => ({ ...prev, estimated_duration: e.target.value }))}
                placeholder="Ex: 2-3 dias"
              />
            </div>

            <div>
              <Label htmlFor="status">Status</Label>
              <Select 
                value={formData.status} 
                onValueChange={(value) => setFormData(prev => ({ ...prev, status: value }))}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="active">Ativo</SelectItem>
                  <SelectItem value="inactive">Inativo</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div>
            <Label htmlFor="required_agents">Agentes Necessários</Label>
            <Input
              id="required_agents"
              value={formData.required_agents}
              onChange={(e) => setFormData(prev => ({ ...prev, required_agents: e.target.value }))}
              placeholder="Agentes separados por vírgula"
            />
          </div>

          <div>
            <Label htmlFor="deliverables">Entregáveis</Label>
            <Input
              id="deliverables"
              value={formData.deliverables}
              onChange={(e) => setFormData(prev => ({ ...prev, deliverables: e.target.value }))}
              placeholder="Entregáveis separados por vírgula"
            />
          </div>

          <div className="flex justify-end gap-2 pt-4">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" disabled={mutation.isPending}>
              {mutation.isPending ? 'Salvando...' : stage ? 'Atualizar' : 'Criar'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}