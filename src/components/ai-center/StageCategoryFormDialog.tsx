import { useState, useEffect } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";

interface StageCategory {
  id: string;
  name: string;
  description: string | null;
  color: string | null;
  icon: string | null;
  order_index?: number;
  methodology_id?: string | null;
}

interface StageCategoryFormDialogProps {
  isOpen: boolean;
  onClose: () => void;
  category: StageCategory | null;
  defaultMethodologyId?: string | null;
}

const AVAILABLE_COLORS = [
  '#6366f1', '#8b5cf6', '#06b6d4', '#10b981', 
  '#f59e0b', '#ef4444', '#ec4899', '#84cc16'
];

export function StageCategoryFormDialog({ isOpen, onClose, category, defaultMethodologyId }: StageCategoryFormDialogProps) {
  const [formData, setFormData] = useState({
    name: '',
    description: '',
    color: '#6366f1',
    icon: 'layers',
    order_index: 0,
    methodology_id: '' as string,
  });

  const { toast } = useToast();
  const queryClient = useQueryClient();

  // Fetch methodologies for the selector
  const { data: methodologiesList } = useQuery({
    queryKey: ['methodologies-list'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('methodologies')
        .select('id, name, color')
        .order('order_index');
      if (error) throw error;
      return data || [];
    },
  });

  useEffect(() => {
    if (category) {
      setFormData({
        name: category.name,
        description: category.description || '',
        color: category.color || '#6366f1',
        icon: category.icon || 'layers',
        order_index: category.order_index || 0,
        methodology_id: category.methodology_id || '',
      });
    } else {
      setFormData({
        name: '',
        description: '',
        color: '#6366f1',
        icon: 'layers',
        order_index: 0,
        methodology_id: defaultMethodologyId || '',
      });
    }
  }, [category, isOpen, defaultMethodologyId]);

  const mutation = useMutation({
    mutationFn: async (data: typeof formData) => {
      const categoryData = {
        name: data.name,
        description: data.description || null,
        color: data.color,
        icon: data.icon,
        order_index: data.order_index,
        methodology_id: data.methodology_id || null,
      };

      if (category) {
        const { error } = await supabase
          .from('stage_categories')
          .update(categoryData)
          .eq('id', category.id);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from('stage_categories')
          .insert(categoryData);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['stage-categories'] });
      queryClient.invalidateQueries({ queryKey: ['methodologies-full-hierarchy'] });
      queryClient.invalidateQueries({ queryKey: ['methodologies-hierarchy'] });
      toast({
        title: category ? "Deliverable updated" : "Deliverable created",
        description: category ? "Deliverable has been updated successfully" : "New deliverable has been created successfully",
      });
      onClose();
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Error saving deliverable",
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

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>
            {category ? 'Edit Deliverable' : 'New Deliverable'}
          </DialogTitle>
        </DialogHeader>
        
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <Label htmlFor="del-methodology">Methodology</Label>
            <Select
              value={formData.methodology_id}
              onValueChange={(val) => setFormData(prev => ({ ...prev, methodology_id: val === '__none__' ? '' : val }))}
            >
              <SelectTrigger>
                <SelectValue placeholder="Select methodology (optional)" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__none__">No methodology (standalone)</SelectItem>
                {(methodologiesList || []).map(m => (
                  <SelectItem key={m.id} value={m.id}>
                    <span className="flex items-center gap-2">
                      <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: m.color || '#6366f1' }} />
                      {m.name}
                    </span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div>
            <Label htmlFor="name">Name *</Label>
            <Input
              id="name"
              value={formData.name}
              onChange={(e) => setFormData(prev => ({ ...prev, name: e.target.value }))}
              placeholder="Deliverable name"
              required
            />
          </div>

          <div>
            <Label htmlFor="description">Description</Label>
            <Textarea
              id="description"
              value={formData.description}
              onChange={(e) => setFormData(prev => ({ ...prev, description: e.target.value }))}
              placeholder="Deliverable description"
              rows={3}
            />
          </div>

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

          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label>Color</Label>
              <div className="flex gap-2 mt-2 flex-wrap">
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
              <Label htmlFor="icon">Icon</Label>
              <Input
                id="icon"
                value={formData.icon}
                onChange={(e) => setFormData(prev => ({ ...prev, icon: e.target.value }))}
                placeholder="Icon name"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-4">
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={mutation.isPending}>
              {mutation.isPending ? 'Saving...' : category ? 'Update' : 'Create'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
