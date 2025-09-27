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
    status: 'active',
    icon: ''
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
        status: stage.status,
        icon: (stage as any).icon || ''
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
        status: 'active',
        icon: ''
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
        title: stage ? "Stage updated" : "Stage created",
        description: stage ? "Stage has been updated successfully" : "New stage has been created successfully",
      });
      onClose();
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Error saving stage",
        variant: "destructive",
      });
    }
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name) {
      toast({
        title: "Required field",
        description: "Name is required",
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
            {stage ? 'Edit Stage' : 'New Stage'}
          </DialogTitle>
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
              <Label htmlFor="category">Category</Label>
              <Select 
                value={formData.category_id} 
                onValueChange={(value) => setFormData(prev => ({ ...prev, category_id: value }))}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select a category" />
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
                placeholder="0"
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
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="inactive">Inactive</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div>
            <Label htmlFor="required_agents">Required Agents</Label>
            <Input
              id="required_agents"
              value={formData.required_agents}
              onChange={(e) => setFormData(prev => ({ ...prev, required_agents: e.target.value }))}
              placeholder="Agents separated by comma"
            />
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

          <div>
            <Label htmlFor="icon">Icon</Label>
            <div className="flex gap-2">
              <Input
                id="icon"
                value={formData.icon || ''}
                onChange={(e) => setFormData(prev => ({ ...prev, icon: e.target.value }))}
                placeholder="Icon name (e.g., search, target, lightbulb)"
                className="flex-1"
              />
              <Button
                type="button"
                variant="outline"
                onClick={() => window.open('https://lucide.dev/icons/', '_blank')}
                className="shrink-0"
              >
                Browse Icons
              </Button>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-4">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={mutation.isPending}>
              {mutation.isPending ? 'Saving...' : stage ? 'Update' : 'Create'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}