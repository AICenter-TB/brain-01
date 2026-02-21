import { useState, useEffect } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { Upload, X, Trash2 } from "lucide-react";

interface MethodologyData {
  id: string;
  name: string;
  description: string | null;
  color: string | null;
  icon: string | null;
  icon_url?: string | null;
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
  const [currentIconUrl, setCurrentIconUrl] = useState<string | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);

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
      setCurrentIconUrl(methodology.icon_url || null);
      setSelectedFile(null);
    } else {
      setFormData({ name: '', description: '', color: '#6366f1', icon: 'layers', order_index: 0 });
      setCurrentIconUrl(null);
      setSelectedFile(null);
    }
  }, [methodology, isOpen]);

  const mutation = useMutation({
    mutationFn: async (data: typeof formData) => {
      let iconUrl = currentIconUrl || (methodology?.icon_url || null);

      if (selectedFile) {
        const fileExt = selectedFile.name.split('.').pop();
        const fileName = `methodology-icons/${crypto.randomUUID()}.${fileExt}`;

        const { error: uploadError } = await supabase.storage
          .from('agent-documents')
          .upload(fileName, selectedFile, { cacheControl: '3600', upsert: false });
        if (uploadError) throw uploadError;

        const { data: { publicUrl } } = supabase.storage
          .from('agent-documents')
          .getPublicUrl(fileName);
        iconUrl = publicUrl;
      }

      const payload = {
        name: data.name,
        description: data.description || null,
        color: data.color,
        icon: data.icon,
        icon_url: iconUrl,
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

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (!file.type.startsWith('image/')) {
        toast({ title: "Invalid file", description: "Please select an image file", variant: "destructive" });
        return;
      }
      if (file.size > 2 * 1024 * 1024) {
        toast({ title: "File too large", description: "Please select an image smaller than 2MB", variant: "destructive" });
        return;
      }
      setSelectedFile(file);
      const reader = new FileReader();
      reader.onloadend = () => setCurrentIconUrl(reader.result as string);
      reader.readAsDataURL(file);
    }
  };

  const handleRemoveIcon = () => {
    setSelectedFile(null);
    setCurrentIconUrl(null);
  };

  const handleClearIcon = async () => {
    if (methodology?.id) {
      const { error } = await supabase.from('methodologies').update({ icon_url: null } as any).eq('id', methodology.id);
      if (error) {
        toast({ title: "Error", description: "Error clearing icon", variant: "destructive" });
        return;
      }
      queryClient.invalidateQueries({ queryKey: ['methodologies-full-hierarchy'] });
      toast({ title: "Icon cleared", description: "Methodology icon has been removed" });
    }
    setCurrentIconUrl(null);
    setSelectedFile(null);
  };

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
      <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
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

          {/* Icon Upload Section */}
          <div className="space-y-3 p-4 border rounded-lg bg-muted/30">
            <div className="flex items-center justify-between">
              <Label className="text-sm font-semibold">Icon Image</Label>
              {currentIconUrl && (
                <div className="flex gap-1">
                  <Button type="button" variant="outline" size="sm" onClick={handleRemoveIcon}>
                    <X className="w-3 h-3 mr-1" /> Cancel
                  </Button>
                  <Button type="button" variant="destructive" size="sm" onClick={handleClearIcon}>
                    <Trash2 className="w-3 h-3 mr-1" /> Clear
                  </Button>
                </div>
              )}
            </div>

            {currentIconUrl ? (
              <div className="flex items-center gap-3 p-3 border rounded-lg bg-background">
                <img
                  src={currentIconUrl}
                  alt="Methodology Icon"
                  className="w-16 h-16 rounded-lg object-cover border"
                />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium">Current Icon</p>
                  <p className="text-xs text-muted-foreground truncate">
                    {selectedFile ? selectedFile.name : 'Uploaded'}
                  </p>
                </div>
              </div>
            ) : (
              <div className="p-4 border-2 border-dashed rounded-lg text-center bg-background">
                <Upload className="w-8 h-8 mx-auto mb-2 text-muted-foreground" />
                <p className="text-xs text-muted-foreground">PNG, JPG or WEBP (max 2MB)</p>
              </div>
            )}

            <Input
              type="file"
              accept="image/*"
              onChange={handleFileSelect}
              className="cursor-pointer"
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
              <Label htmlFor="meth-icon">Fallback Icon Name</Label>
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
