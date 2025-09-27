import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Plus, Search, Pencil, Trash2 } from "lucide-react";
import { StageFormDialog } from "./StageFormDialog";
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
  created_at: string;
  stage_categories?: {
    name: string;
    color: string;
  };
}

export function StagesManagement() {
  const [searchTerm, setSearchTerm] = useState("");
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingStage, setEditingStage] = useState<Stage | null>(null);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: stages, isLoading } = useQuery({
    queryKey: ['stages'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('stages')
        .select(`
          *,
          stage_categories (
            name,
            color
          )
        `)
        .order('order_index');
      
      if (error) throw error;
      return data as Stage[];
    }
  });

  const deleteStageMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from('stages')
        .delete()
        .eq('id', id);
      
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['stages'] });
      toast({
        title: "Etapa excluída",
        description: "Etapa foi excluída com sucesso",
      });
    },
    onError: () => {
      toast({
        title: "Erro",
        description: "Erro ao excluir etapa",
        variant: "destructive",
      });
    }
  });

  const filteredStages = stages?.filter(stage =>
    stage.name.toLowerCase().includes(searchTerm.toLowerCase())
  ) || [];

  const handleEdit = (stage: Stage) => {
    setEditingStage(stage);
    setIsDialogOpen(true);
  };

  const handleDelete = (stage: Stage) => {
    if (confirm(`Tem certeza que deseja excluir a etapa "${stage.name}"?`)) {
      deleteStageMutation.mutate(stage.id);
    }
  };

  const handleCreateNew = () => {
    setEditingStage(null);
    setIsDialogOpen(true);
  };

  const handleCloseDialog = () => {
    setIsDialogOpen(false);
    setEditingStage(null);
  };

  const getStatusColor = (status: string) => {
    return status === 'active' ? 'bg-green-500' : 'bg-gray-500';
  };

  if (isLoading) {
    return <div>Carregando etapas...</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div className="relative max-w-sm">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground w-4 h-4" />
          <Input
            placeholder="Buscar etapas..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-10"
          />
        </div>
        <Button onClick={handleCreateNew}>
          <Plus className="w-4 h-4 mr-2" />
          Nova Etapa
        </Button>
      </div>

      <div className="grid gap-4">
        {filteredStages.map((stage) => (
          <div key={stage.id} className="border rounded-lg p-4 space-y-4">
            <div className="flex items-start justify-between">
              <div className="flex-1">
                <div className="flex items-center gap-3 mb-2">
                  <h3 className="font-semibold">{stage.name}</h3>
                  <Badge className="text-xs">#{stage.order_index}</Badge>
                  {stage.stage_categories && (
                    <Badge 
                      variant="secondary"
                      style={{ backgroundColor: stage.stage_categories.color }}
                      className="text-white"
                    >
                      {stage.stage_categories.name}
                    </Badge>
                  )}
                  <Badge 
                    variant="secondary" 
                    className={`text-white ${getStatusColor(stage.status)}`}
                  >
                    {stage.status === 'active' ? 'Ativo' : 'Inativo'}
                  </Badge>
                </div>
                
                {stage.description && (
                  <p className="text-sm text-muted-foreground mb-2">{stage.description}</p>
                )}
                
                {stage.estimated_duration && (
                  <p className="text-xs text-muted-foreground">
                    Duração estimada: {stage.estimated_duration}
                  </p>
                )}
              </div>
              
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handleEdit(stage)}
                >
                  <Pencil className="w-3 h-3 mr-1" />
                  Editar
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handleDelete(stage)}
                  className="text-red-600 hover:text-red-700"
                >
                  <Trash2 className="w-3 h-3 mr-1" />
                  Excluir
                </Button>
              </div>
            </div>
            
            {stage.required_agents && stage.required_agents.length > 0 && (
              <div>
                <p className="text-xs text-muted-foreground mb-1">Agentes necessários:</p>
                <div className="flex flex-wrap gap-1">
                  {stage.required_agents.map((agent, index) => (
                    <Badge key={index} variant="outline" className="text-xs">
                      {agent}
                    </Badge>
                  ))}
                </div>
              </div>
            )}
            
            {stage.deliverables && stage.deliverables.length > 0 && (
              <div>
                <p className="text-xs text-muted-foreground mb-1">Entregáveis:</p>
                <div className="flex flex-wrap gap-1">
                  {stage.deliverables.map((deliverable, index) => (
                    <Badge key={index} variant="outline" className="text-xs">
                      {deliverable}
                    </Badge>
                  ))}
                </div>
              </div>
            )}
          </div>
        ))}
      </div>

      <StageFormDialog
        isOpen={isDialogOpen}
        onClose={handleCloseDialog}
        stage={editingStage}
      />
    </div>
  );
}