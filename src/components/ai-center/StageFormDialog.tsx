import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { Plus, Trash2, Zap } from "lucide-react";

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
  agent_id: string | null;
}

interface StageCategory {
  id: string;
  name: string;
}

interface Agent {
  id: string;
  name: string;
  category: string;
  status: string;
  is_plus: boolean;
}

interface StageFormDialogProps {
  isOpen: boolean;
  onClose: () => void;
  stage: Stage | null;
  defaultCategoryId?: string | null;
}

export function StageFormDialog({ isOpen, onClose, stage, defaultCategoryId }: StageFormDialogProps) {
  const [formData, setFormData] = useState({
    name: '',
    description: '',
    category_id: '',
    order_index: 0,
    estimated_duration: '',
    deliverables: '',
    status: 'active',
  });
  const [selectedAgents, setSelectedAgents] = useState<{ agent_id: string; order_index: number }[]>([]);
  const [agentToAdd, setAgentToAdd] = useState('');

  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: categories } = useQuery({
    queryKey: ['stage-categories-select'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('stage_categories')
        .select('id, name')
        .order('name');
      if (error) throw error;
      return data as StageCategory[];
    }
  });

  const { data: agents } = useQuery({
    queryKey: ['agents-for-stages-select'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('agents')
        .select('id, name, category, status, is_plus')
        .eq('status', 'available')
        .order('name');
      if (error) throw error;
      return data as Agent[];
    }
  });

  // Load existing stage_agents when editing
  const { data: existingStageAgents } = useQuery({
    queryKey: ['stage-agents', stage?.id],
    queryFn: async () => {
      if (!stage?.id) return [];
      const { data, error } = await supabase
        .from('stage_agents')
        .select('agent_id, order_index')
        .eq('stage_id', stage.id)
        .order('order_index');
      if (error) throw error;
      return data || [];
    },
    enabled: !!stage?.id && isOpen,
  });

  useEffect(() => {
    if (isOpen) {
      if (stage) {
        setFormData({
          name: stage.name,
          description: stage.description || '',
          category_id: stage.category_id || '',
          order_index: stage.order_index,
          estimated_duration: stage.estimated_duration || '',
          deliverables: stage.deliverables?.join(', ') || '',
          status: stage.status,
        });
      } else {
        setFormData({
          name: '',
          description: '',
          category_id: defaultCategoryId || '',
          order_index: 0,
          estimated_duration: '',
          deliverables: '',
          status: 'active',
        });
        setSelectedAgents([]);
      }
    }
  }, [stage, isOpen, defaultCategoryId]);

  useEffect(() => {
    if (existingStageAgents && existingStageAgents.length > 0) {
      setSelectedAgents(existingStageAgents.map(sa => ({
        agent_id: sa.agent_id,
        order_index: sa.order_index,
      })));
    }
  }, [existingStageAgents]);

  const mutation = useMutation({
    mutationFn: async (data: typeof formData) => {
      const stageData = {
        name: data.name,
        description: data.description || null,
        category_id: data.category_id || null,
        order_index: data.order_index,
        estimated_duration: data.estimated_duration || null,
        deliverables: data.deliverables.split(',').map(d => d.trim()).filter(Boolean),
        status: data.status,
      };

      let stageId: string;

      if (stage) {
        const { error } = await supabase
          .from('stages')
          .update(stageData)
          .eq('id', stage.id);
        if (error) throw error;
        stageId = stage.id;
      } else {
        const { data: inserted, error } = await supabase
          .from('stages')
          .insert(stageData)
          .select('id')
          .single();
        if (error) throw error;
        stageId = inserted.id;
      }

      // Sync stage_agents: delete existing, re-insert
      await supabase.from('stage_agents').delete().eq('stage_id', stageId);
      
      if (selectedAgents.length > 0) {
        const inserts = selectedAgents.map((sa, index) => ({
          stage_id: stageId,
          agent_id: sa.agent_id,
          order_index: index,
        }));
        const { error: saError } = await supabase.from('stage_agents').insert(inserts);
        if (saError) throw saError;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['methodologies-hierarchy'] });
      queryClient.invalidateQueries({ queryKey: ['stages'] });
      toast({
        title: stage ? "Stage updated" : "Stage created",
        description: stage ? "Stage has been updated successfully" : "New stage has been created successfully",
      });
      onClose();
    },
    onError: (err: any) => {
      toast({
        title: "Error",
        description: err?.message || "Error saving stage",
        variant: "destructive",
      });
    }
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name) {
      toast({ title: "Required field", description: "Name is required", variant: "destructive" });
      return;
    }
    mutation.mutate(formData);
  };

  const handleAddAgent = () => {
    if (!agentToAdd) return;
    if (selectedAgents.some(sa => sa.agent_id === agentToAdd)) {
      toast({ title: "Already added", description: "This agent is already in this stage", variant: "destructive" });
      return;
    }
    setSelectedAgents(prev => [...prev, { agent_id: agentToAdd, order_index: prev.length }]);
    setAgentToAdd('');
  };

  const handleRemoveAgent = (agentId: string) => {
    setSelectedAgents(prev => prev.filter(sa => sa.agent_id !== agentId));
  };

  const getAgentName = (agentId: string) => {
    return agents?.find(a => a.id === agentId)?.name || 'Unknown';
  };

  const getAgentIsPlus = (agentId: string) => {
    return agents?.find(a => a.id === agentId)?.is_plus || false;
  };

  const availableAgents = agents?.filter(a => !selectedAgents.some(sa => sa.agent_id === a.id)) || [];

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{stage ? 'Edit Stage' : 'New Stage'}</DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label htmlFor="name">Name *</Label>
              <Input
                id="name"
                value={formData.name}
                onChange={(e) => setFormData(prev => ({ ...prev, name: e.target.value }))}
                placeholder="Stage name"
                required
              />
            </div>
            <div>
              <Label htmlFor="category">Methodology</Label>
              <Select
                value={formData.category_id}
                onValueChange={(value) => setFormData(prev => ({ ...prev, category_id: value }))}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select methodology" />
                </SelectTrigger>
                <SelectContent>
                  {categories?.map(cat => (
                    <SelectItem key={cat.id} value={cat.id}>{cat.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div>
            <Label htmlFor="description">Description</Label>
            <Textarea
              id="description"
              value={formData.description}
              onChange={(e) => setFormData(prev => ({ ...prev, description: e.target.value }))}
              placeholder="Stage description"
              rows={3}
            />
          </div>

          <div className="grid grid-cols-3 gap-4">
            <div>
              <Label htmlFor="order_index">Order</Label>
              <Input
                id="order_index"
                type="number"
                value={formData.order_index}
                onChange={(e) => setFormData(prev => ({ ...prev, order_index: parseInt(e.target.value) || 0 }))}
              />
            </div>
            <div>
              <Label htmlFor="estimated_duration">Estimated Duration</Label>
              <Input
                id="estimated_duration"
                value={formData.estimated_duration}
                onChange={(e) => setFormData(prev => ({ ...prev, estimated_duration: e.target.value }))}
                placeholder="e.g. 2-3 days"
              />
            </div>
            <div>
              <Label htmlFor="status">Status</Label>
              <Select
                value={formData.status}
                onValueChange={(value) => setFormData(prev => ({ ...prev, status: value }))}
              >
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="inactive">Inactive</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div>
            <Label htmlFor="deliverables">Deliverables</Label>
            <Input
              id="deliverables"
              value={formData.deliverables}
              onChange={(e) => setFormData(prev => ({ ...prev, deliverables: e.target.value }))}
              placeholder="Deliverables separated by comma"
            />
          </div>

          {/* Agents Management */}
          <div className="space-y-3 p-4 border rounded-lg bg-muted/30">
            <Label className="text-base font-semibold">Stage Agents (ordered)</Label>
            <p className="text-xs text-muted-foreground">
              Add agents to this stage. They will be executed in the order shown below.
            </p>

            {/* Agent list */}
            {selectedAgents.length > 0 && (
              <div className="space-y-1.5">
                {selectedAgents.map((sa, index) => (
                  <div key={sa.agent_id} className="flex items-center justify-between bg-background rounded-md px-3 py-2 border">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-mono text-muted-foreground w-5">{index + 1}.</span>
                      <span className="text-sm font-medium">{getAgentName(sa.agent_id)}</span>
                      {getAgentIsPlus(sa.agent_id) && (
                        <Badge className="text-[10px] px-1.5 py-0 bg-amber-500/10 text-amber-600 border-amber-500/30">
                          <Zap className="w-2.5 h-2.5 mr-0.5" />
                          Plus
                        </Badge>
                      )}
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-6 w-6 text-destructive"
                      onClick={() => handleRemoveAgent(sa.agent_id)}
                    >
                      <Trash2 className="w-3 h-3" />
                    </Button>
                  </div>
                ))}
              </div>
            )}

            {/* Add agent */}
            <div className="flex gap-2">
              <Select value={agentToAdd} onValueChange={setAgentToAdd}>
                <SelectTrigger className="flex-1">
                  <SelectValue placeholder="Select an agent to add" />
                </SelectTrigger>
                <SelectContent>
                  {availableAgents.map(agent => (
                    <SelectItem key={agent.id} value={agent.id}>
                      {agent.name} ({agent.category})
                      {agent.is_plus ? ' ⚡ Plus' : ''}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button type="button" variant="outline" onClick={handleAddAgent} disabled={!agentToAdd}>
                <Plus className="w-4 h-4" />
              </Button>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-4">
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={mutation.isPending}>
              {mutation.isPending ? 'Saving...' : stage ? 'Update' : 'Create'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
