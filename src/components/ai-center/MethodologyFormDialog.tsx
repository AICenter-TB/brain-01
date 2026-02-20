import { useState, useEffect } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";

interface MethodologyData {
  id: string;
  name: string;
  description: string | null;
  color: string | null;
  icon: string | null;
  order_index?: number;
}

interface MethodologyFormDialogProps {
  isOpen: boolean;
  onClose: () => void;
  methodology: MethodologyData | null;
}

const AVAILABLE_COLORS = [
  '#6366f1', '#8b5cf6', '#06b6d4', '#10b981',
  '#f59e0b', '#ef4444', '#ec4899', '#84cc16'
];

export function MethodologyFormDialog({ isOpen, onClose, methodology }: MethodologyFormDialogProps) {
  const [formData, setFormData] = useState({
    name: '',
    description: '',
    color: '#6366f1',
    icon: 'layers',
    order_index: 0,
  });

  const { toast } = useToast();
  const queryClient = useQueryClient();

  useEffect(() => {
    if (methodology) {
      setFormData({
        name: methodology.name,
        description: methodology.description || '',
        color: methodology.color || '#6366f1',
        icon: methodology.icon || 'layers',
        order_index: methodology.order_index || 0,
      });
    } else {
      setFormData({ name: '', description: '', color: '#6366f1', icon: 'layers', order_index: 0 });
    }
  }, [methodology, isOpen]);

  const mutation = useMutation({
    mutationFn: async (data: typeof formData) => {
      const payload = {
        name: data.name,
        description: data.description || null,
        color: data.color,
        icon: data.icon,
        order_index: data.order_index,
      };

      if (methodology) {
        const { error } = await supabase.from('methodologies').update(payload).eq('id', methodology.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from('methodologies').insert(payload);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['methodologies-full-hierarchy'] });
      toast({
        title: methodology ? "Methodology updated" : "Methodology created",
        description: methodology ? "Methodology has been updated successfully" : "New methodology has been created successfully",
      });
      onClose();
    },
    onError: () => {
      toast({ title: "Error", description: "Error saving methodology", variant: "destructive" });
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
          <DialogTitle>{methodology ? 'Edit Methodology' : 'New Methodology'}</DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <Label htmlFor="meth-name">Name *</Label>
            <Input
              id="meth-name"
              value={formData.name}
              onChange={(e) => setFormData(prev => ({ ...prev, name: e.target.value }))}
              placeholder="Methodology name"
              required
            />
          </div>

          <div>
            <Label htmlFor="meth-desc">Description</Label>
            <Textarea
              id="meth-desc"
              value={formData.description}
              onChange={(e) => setFormData(prev => ({ ...prev, description: e.target.value }))}
              placeholder="Methodology description"
              rows={3}
            />
          </div>

          <div>
            <Label htmlFor="meth-order">Order</Label>
            <Input
              id="meth-order"
              type="number"
              value={formData.order_index}
              onChange={(e) => setFormData(prev => ({ ...prev, order_index: parseInt(e.target.value) || 0 }))}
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
                    className={`w-8 h-8 rounded-full border-2 ${formData.color === color ? 'border-foreground' : 'border-transparent'}`}
                    style={{ backgroundColor: color }}
                    onClick={() => setFormData(prev => ({ ...prev, color }))}
                  />
                ))}
              </div>
            </div>
            <div>
              <Label htmlFor="meth-icon">Icon</Label>
              <Input
                id="meth-icon"
                value={formData.icon}
                onChange={(e) => setFormData(prev => ({ ...prev, icon: e.target.value }))}
                placeholder="Icon name"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-4">
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={mutation.isPending}>
              {mutation.isPending ? 'Saving...' : methodology ? 'Update' : 'Create'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
