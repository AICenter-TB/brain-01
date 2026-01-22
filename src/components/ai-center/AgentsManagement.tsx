import { useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Plus, Search, Pencil, Trash2, MessageCircle } from "lucide-react";
import { AgentFormDialog } from "./AgentFormDialog";
import { AgentTestChat } from "./AgentTestChat";
import { useToast } from "@/hooks/use-toast";
import { entityApi } from "@/lib/secureClient";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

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
  icone_url: string | null;
  created_at: string;
  agent_type: string;
}

export function AgentsManagement() {
  const [searchTerm, setSearchTerm] = useState("");
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingAgent, setEditingAgent] = useState<Agent | null>(null);
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [chatAgent, setChatAgent] = useState<Agent | null>(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [agentToDelete, setAgentToDelete] = useState<Agent | null>(null);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: agents, isLoading, error } = useQuery({
    queryKey: ['ai-center-agents'],
    queryFn: async () => {
      const { data, error } = await entityApi.agents.list();
      if (error) throw new Error(error.message || 'Failed to load agents');
      // A API retorna { data: [...], pagination: {...} }
      const agentsList = (data as any)?.data || data || [];
      return agentsList as Agent[];
    }
  });

  const toggleStatusMutation = useMutation({
    mutationFn: async ({ id, newStatus }: { id: string; newStatus: string }) => {
      const { error } = await entityApi.agents.update(id, { status: newStatus });
      if (error) throw new Error(error.message || 'Failed to update status');
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['ai-center-agents'] });
      toast({
        title: "Status updated",
        description: "Agent status has been changed successfully",
      });
    },
    onError: (err: any) => {
      toast({
        title: "Error",
        description: err?.message || "Error changing agent status",
        variant: "destructive",
      });
    }
  });

  const deleteAgentMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await entityApi.agents.delete(id);
      if (error) throw new Error(error.message || 'Failed to delete agent');
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['ai-center-agents'] });
      setDeleteDialogOpen(false);
      setAgentToDelete(null);
      toast({
        title: "Agente excluído",
        description: "O agente foi excluído com sucesso",
      });
    },
    onError: (error: any) => {
      setDeleteDialogOpen(false);
      setAgentToDelete(null);
      toast({
        title: "Erro",
        description: error.message || "Erro ao excluir agente",
        variant: "destructive",
      });
    }
  });

  const filteredAgents = useMemo(() => {
    const list = agents || [];
    const q = searchTerm.trim().toLowerCase();
    if (!q) return list;
    return list.filter((agent) =>
      agent.name.toLowerCase().includes(q) ||
      agent.category.toLowerCase().includes(q)
    );
  }, [agents, searchTerm]);

  const handleToggleStatus = (agent: Agent) => {
    const newStatus = agent.status === 'available' ? 'disabled' : 'available';
    toggleStatusMutation.mutate({ id: agent.id, newStatus });
  };

  const handleEdit = (agent: Agent) => {
    setEditingAgent(agent);
    setIsDialogOpen(true);
  };

  const handleDelete = (agent: Agent) => {
    setAgentToDelete(agent);
    setDeleteDialogOpen(true);
  };

  const confirmDelete = () => {
    if (agentToDelete) {
      deleteAgentMutation.mutate(agentToDelete.id);
    }
  };

  const handleCreateNew = () => {
    setEditingAgent(null);
    setIsDialogOpen(true);
  };

  const handleCloseDialog = () => {
    setIsDialogOpen(false);
    setEditingAgent(null);
  };

  const handleTestAgent = (agent: Agent) => {
    setChatAgent(agent);
    setIsChatOpen(true);
  };

  const handleCloseChatDialog = () => {
    setIsChatOpen(false);
    setChatAgent(null);
  };

  if (isLoading) {
    return <div>Loading agents...</div>;
  }

  if (error) {
    return (
      <div className="space-y-3">
        <div className="text-sm text-destructive">Failed to load agents.</div>
        <Button
          variant="outline"
          onClick={() => queryClient.invalidateQueries({ queryKey: ['ai-center-agents'] })}
        >
          Try again
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div className="relative max-w-sm">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground w-4 h-4" />
          <Input
            placeholder="Search agents..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-10"
          />
        </div>
        <Button onClick={handleCreateNew}>
          <Plus className="w-4 h-4 mr-2" />
          New Agent
        </Button>
      </div>

      <div className="grid gap-4">
        {filteredAgents.map((agent) => (
          <div key={agent.id} className="border rounded-lg p-4 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full flex items-center justify-center overflow-hidden bg-primary text-primary-foreground">
                  {agent.icone_url ? (
                    <img
                      src={agent.icone_url}
                      alt={agent.name}
                      className="w-full h-full object-cover"
                      loading="lazy"
                    />
                  ) : (
                    <span className="font-medium">
                      {agent.name.charAt(0).toUpperCase()}
                    </span>
                  )}
                </div>
                <div>
                  <h3 className="font-semibold">{agent.name}</h3>
                  <p className="text-sm text-muted-foreground">{agent.category}</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Badge variant={agent.status === 'available' ? 'default' : 'secondary'}>
                  {agent.status === 'available' ? 'Active' : 'Inactive'}
                </Badge>
                <Switch
                  checked={agent.status === 'available'}
                  onCheckedChange={() => handleToggleStatus(agent)}
                />
              </div>
            </div>
            
            {agent.description && (
              <p className="text-sm text-muted-foreground">{agent.description}</p>
            )}
            
            {agent.capabilities && agent.capabilities.length > 0 && (
              <div className="flex flex-wrap gap-1">
                {agent.capabilities.map((capability, index) => (
                  <Badge key={index} variant="outline" className="text-xs">
                    {capability}
                  </Badge>
                ))}
              </div>
            )}
            
            <div className="flex justify-end gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => handleTestAgent(agent)}
              >
                <MessageCircle className="w-3 h-3 mr-1" />
                Test Chat
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => handleEdit(agent)}
              >
                <Pencil className="w-3 h-3 mr-1" />
                Edit
              </Button>
              <Button
                variant="destructive"
                size="sm"
                onClick={() => handleDelete(agent)}
              >
                <Trash2 className="w-3 h-3 mr-1" />
                Delete
              </Button>
            </div>
          </div>
        ))}
      </div>

      <AgentFormDialog
        isOpen={isDialogOpen}
        onClose={handleCloseDialog}
        agent={editingAgent}
      />

      {chatAgent && (
        <AgentTestChat
          agent={chatAgent}
          isOpen={isChatOpen}
          onClose={handleCloseChatDialog}
        />
      )}

      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirmar exclusão</AlertDialogTitle>
            <AlertDialogDescription>
              Tem certeza que deseja excluir o agente "{agentToDelete?.name}"? Esta ação não pode ser desfeita e todos os dados relacionados serão removidos.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction 
              onClick={confirmDelete}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}