import { useState, useEffect } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useSecureAuth } from "@/hooks/useSecureAuth";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";

interface Block {
  id: string;
  name: string;
  description: string | null;
  order_index: number | null;
  estimated_duration: string | null;
  status: string;
  created_by: string | null;
  project_id: string | null;
}

interface BlockFormDialogProps {
  isOpen: boolean;
  onClose: () => void;
  block: Block | null;
}

export function BlockFormDialog({ isOpen, onClose, block }: BlockFormDialogProps) {
  const { user } = useSecureAuth();
  const [formData, setFormData] = useState({
    name: "",
    description: "",
    order_index: 0,
    estimated_duration: "",
    status: "active",
  });

  const { toast } = useToast();
  const queryClient = useQueryClient();

  useEffect(() => {
    if (isOpen) {
      if (block) {
        setFormData({
          name: block.name,
          description: block.description || "",
          order_index: block.order_index ?? 0,
          estimated_duration: block.estimated_duration || "",
          status: block.status,
        });
      } else {
        setFormData({
          name: "",
          description: "",
          order_index: 0,
          estimated_duration: "",
          status: "active",
        });
      }
    }
  }, [block, isOpen]);

  const mutation = useMutation({
    mutationFn: async (data: typeof formData) => {
      const payload: Record<string, any> = {
        name: data.name,
        description: data.description || null,
        order_index: data.order_index,
        estimated_duration: data.estimated_duration || null,
        status: data.status,
      };

      if (block) {
        const { error } = await supabase.from("stages").update(payload).eq("id", block.id);
        if (error) throw error;
      } else {
        // Stamp creator on insert; project_id stays NULL → admin template
        payload.created_by = user?.id || null;
        payload.project_id = null;
        const { error } = await supabase.from("stages").insert(payload as any);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["ai-center-blocks"] });
      toast({ title: block ? "Block updated" : "Block created" });
      onClose();
    },
    onError: (err: any) => {
      toast({ title: "Error", description: err?.message || "Failed to save block", variant: "destructive" });
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name.trim()) {
      toast({ title: "Required field", description: "Name is required", variant: "destructive" });
      return;
    }
    mutation.mutate(formData);
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>{block ? "Edit Block" : "New Block"}</DialogTitle>
          <DialogDescription>
            Blocks group related tasks. Created blocks are saved as admin templates available to all projects.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <Label htmlFor="name">Name *</Label>
            <Input
              id="name"
              value={formData.name}
              onChange={(e) => setFormData(prev => ({ ...prev, name: e.target.value }))}
              placeholder="e.g. Research & Discovery"
              required
            />
          </div>

          <div>
            <Label htmlFor="description">Description</Label>
            <Textarea
              id="description"
              value={formData.description}
              onChange={(e) => setFormData(prev => ({ ...prev, description: e.target.value }))}
              placeholder="What this block represents"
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
              <Label htmlFor="estimated_duration">Duration</Label>
              <Input
                id="estimated_duration"
                value={formData.estimated_duration}
                onChange={(e) => setFormData(prev => ({ ...prev, estimated_duration: e.target.value }))}
                placeholder="e.g. 2-3 days"
              />
            </div>
            <div>
              <Label htmlFor="status">Status</Label>
              <Select value={formData.status} onValueChange={(value) => setFormData(prev => ({ ...prev, status: value }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="inactive">Inactive</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={mutation.isPending}>
              {mutation.isPending ? "Saving..." : block ? "Update" : "Create"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
