import { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { KanbanColumn } from '@/hooks/useKanban';

const PRESET_COLORS = [
  '#6366f1', '#8b5cf6', '#06b6d4', '#10b981', '#f59e0b',
  '#ef4444', '#ec4899', '#14b8a6', '#f97316', '#84cc16'
];

interface EditColumnDialogProps {
  column: KanbanColumn | null;
  onOpenChange: (open: boolean) => void;
  onUpdateColumn: (columnId: string, updates: { title?: string; color?: string }) => void;
}

export function EditColumnDialog({ column, onOpenChange, onUpdateColumn }: EditColumnDialogProps) {
  const [title, setTitle] = useState('');
  const [selectedColor, setSelectedColor] = useState(PRESET_COLORS[0]);

  useEffect(() => {
    if (column) {
      setTitle(column.title);
      setSelectedColor(column.color);
    }
  }, [column]);

  const handleSubmit = () => {
    if (column && title.trim()) {
      onUpdateColumn(column.id, {
        title: title.trim(),
        color: selectedColor,
      });
      onOpenChange(false);
    }
  };

  return (
    <Dialog open={!!column} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Edit Column</DialogTitle>
        </DialogHeader>
        
        <div className="space-y-4 py-4">
          <div className="space-y-2">
            <Label htmlFor="edit-title">Column Title</Label>
            <Input
              id="edit-title"
              placeholder="Enter column title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={50}
            />
          </div>

          <div className="space-y-2">
            <Label>Column Color</Label>
            <div className="flex flex-wrap gap-2">
              {PRESET_COLORS.map((color) => (
                <button
                  key={color}
                  onClick={() => setSelectedColor(color)}
                  className={`w-8 h-8 rounded-full border-2 transition-all ${
                    selectedColor === color ? 'border-foreground scale-110' : 'border-transparent'
                  }`}
                  style={{ backgroundColor: color }}
                />
              ))}
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={handleSubmit} disabled={!title.trim()}>
            Update Column
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
