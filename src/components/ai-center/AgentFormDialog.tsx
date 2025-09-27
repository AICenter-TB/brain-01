import { useState, useEffect } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";

interface Agent {
  id: string;
  name: string;
  description: string | null;
  category: string;
  status: string;
  capabilities: string[];
  color: string | null;
  icon: string | null;
  prompt: string | null;
}

interface AgentFormDialogProps {
  isOpen: boolean;
  onClose: () => void;
  agent: Agent | null;
}

const AGENT_CATEGORIES = [
  'Marketing',
  'Vendas', 
  'Atendimento',
  'Análise',
  'Criação',
  'Planejamento',
  'Pesquisa',
  'Outro'
];

const AVAILABLE_COLORS = [
  '#6366f1', '#8b5cf6', '#06b6d4', '#10b981', 
  '#f59e0b', '#ef4444', '#ec4899', '#84cc16'
];

export function AgentFormDialog({ isOpen, onClose, agent }: AgentFormDialogProps) {
  const [formData, setFormData] = useState({
    name: '',
    description: '',
    category: '',
    color: '#6366f1',
    icon: 'brain',
    prompt: '',
    capabilities: '',
    status: 'available'
  });

  const { toast } = useToast();
  const queryClient = useQueryClient();

  useEffect(() => {
    if (agent) {
      setFormData({
        name: agent.name,
        description: agent.description || '',
        category: agent.category,
        color: agent.color || '#6366f1',
        icon: agent.icon || 'brain',
        prompt: agent.prompt || '',
        capabilities: agent.capabilities?.join(', ') || '',
        status: agent.status
      });
    } else {
      setFormData({
        name: '',
        description: '',
        category: '',
        color: '#6366f1',
        icon: 'brain',
        prompt: '',
        capabilities: '',
        status: 'available'
      });
    }
  }, [agent]);

  const mutation = useMutation({
    mutationFn: async (data: typeof formData) => {
      const agentData = {
        name: data.name,
        description: data.description || null,
        category: data.category,
        color: data.color,
        icon: data.icon,
        prompt: data.prompt || null,
        capabilities: data.capabilities.split(',').map(c => c.trim()).filter(Boolean),
        status: data.status
      };

      if (agent) {
        const { error } = await supabase
          .from('agents')
          .update(agentData)
          .eq('id', agent.id);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from('agents')
          .insert(agentData);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['ai-center-agents'] });
      toast({
        title: agent ? "Agente atualizado" : "Agente criado",
        description: agent ? "Agente foi atualizado com sucesso" : "Novo agente foi criado com sucesso",
      });
      onClose();
    },
    onError: () => {
      toast({
        title: "Erro",
        description: "Erro ao salvar agente",
        variant: "destructive",
      });
    }
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name || !formData.category) {
      toast({
        title: "Campos obrigatórios",
        description: "Nome e categoria são obrigatórios",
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
            {agent ? 'Editar Agente' : 'Novo Agente'}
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
                placeholder="Nome do agente"
                required
              />
            </div>
            
            <div>
              <Label htmlFor="category">Categoria *</Label>
              <Select 
                value={formData.category} 
                onValueChange={(value) => setFormData(prev => ({ ...prev, category: value }))}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Selecione uma categoria" />
                </SelectTrigger>
                <SelectContent>
                  {AGENT_CATEGORIES.map(category => (
                    <SelectItem key={category} value={category}>
                      {category}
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
              placeholder="Descrição do agente"
              rows={3}
            />
          </div>

          <div>
            <Label htmlFor="prompt">Prompt do Sistema</Label>
            <Textarea
              id="prompt"
              value={formData.prompt}
              onChange={(e) => setFormData(prev => ({ ...prev, prompt: e.target.value }))}
              placeholder="Prompt que define o comportamento do agente"
              rows={5}
            />
          </div>

          <div>
            <Label htmlFor="capabilities">Capacidades</Label>
            <Input
              id="capabilities"
              value={formData.capabilities}
              onChange={(e) => setFormData(prev => ({ ...prev, capabilities: e.target.value }))}
              placeholder="Capacidades separadas por vírgula"
            />
          </div>

          <div className="grid grid-cols-3 gap-4">
            <div>
              <Label htmlFor="color">Cor</Label>
              <div className="flex gap-2 mt-2">
                {AVAILABLE_COLORS.map(color => (
                  <button
                    key={color}
                    type="button"
                    className={`w-8 h-8 rounded-full border-2 ${
                      formData.color === color ? 'border-foreground' : 'border-transparent'
                    }`}
                    style={{ backgroundColor: color }}
                    onClick={() => setFormData(prev => ({ ...prev, color }))}
                  />
                ))}
              </div>
            </div>

            <div>
              <Label htmlFor="icon">Ícone</Label>
              <Input
                id="icon"
                value={formData.icon}
                onChange={(e) => setFormData(prev => ({ ...prev, icon: e.target.value }))}
                placeholder="Nome do ícone"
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
                  <SelectItem value="available">Ativo</SelectItem>
                  <SelectItem value="disabled">Inativo</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-4">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" disabled={mutation.isPending}>
              {mutation.isPending ? 'Salvando...' : agent ? 'Atualizar' : 'Criar'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}