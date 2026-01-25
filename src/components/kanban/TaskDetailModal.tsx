import { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Calendar, Clock, Tag, Palette } from 'lucide-react';
import { KanbanTask } from '@/hooks/useKanban';

const PRESET_COLORS = [
  '#6366f1', '#8b5cf6', '#06b6d4', '#10b981', '#f59e0b',
  '#ef4444', '#ec4899', '#14b8a6', '#f97316', '#84cc16'
];

const priorityLabels = {
  low: 'Low',
  medium: 'Medium',
  high: 'High',
};

const priorityColors = {
  high: 'bg-destructive text-destructive-foreground',
  medium: 'bg-warning text-warning-foreground',
  low: 'bg-muted text-muted-foreground',
};

interface TaskDetailModalProps {
  task: KanbanTask | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onUpdateTask: (taskId: string, updates: Partial<KanbanTask>) => void;
  isReadOnly?: boolean;
}

export function TaskDetailModal({ task, open, onOpenChange, onUpdateTask, isReadOnly = false }: TaskDetailModalProps) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState('medium');
  const [status, setStatus] = useState('open');
  const [selectedColor, setSelectedColor] = useState(PRESET_COLORS[0]);
  const [isEditing, setIsEditing] = useState(false);

  useEffect(() => {
    if (task) {
      setTitle(task.title);
      setDescription(task.description || '');
      setPriority(task.priority);
      setStatus(task.status);
      setSelectedColor(task.color || PRESET_COLORS[0]);
      setIsEditing(false);
    }
  }, [task]);

  const handleSave = () => {
    if (task && title.trim()) {
      onUpdateTask(task.id, {
        title: title.trim(),
        description: description.trim() || null,
        priority,
        status,
        color: selectedColor,
      });
      setIsEditing(false);
    }
  };

  const handleClose = () => {
    setIsEditing(false);
    onOpenChange(false);
  };

  if (!task) return null;

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <div 
              className="w-3 h-3 rounded-full shrink-0" 
              style={{ backgroundColor: selectedColor }} 
            />
            {isEditing ? 'Edit Task' : 'Task Details'}
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4 py-4">
          {/* Title */}
          <div className="space-y-2">
            <Label htmlFor="task-title">Title</Label>
            {isEditing ? (
              <Input
                id="task-title"
                placeholder="Enter task title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={100}
              />
            ) : (
              <p className="text-sm font-medium p-2 bg-muted/50 rounded-md">{task.title}</p>
            )}
          </div>

          {/* Description */}
          <div className="space-y-2">
            <Label htmlFor="task-description">Description</Label>
            {isEditing ? (
              <Textarea
                id="task-description"
                placeholder="Enter task description"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                maxLength={500}
                rows={4}
              />
            ) : (
              <p className="text-sm text-muted-foreground p-2 bg-muted/50 rounded-md min-h-[60px]">
                {task.description || 'No description provided'}
              </p>
            )}
          </div>

          {/* Priority & Status Row */}
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="task-priority" className="flex items-center gap-1">
                <Tag className="h-3 w-3" />
                Priority
              </Label>
              {isEditing ? (
                <Select value={priority} onValueChange={setPriority}>
                  <SelectTrigger id="task-priority">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="low">Low</SelectItem>
                    <SelectItem value="medium">Medium</SelectItem>
                    <SelectItem value="high">High</SelectItem>
                  </SelectContent>
                </Select>
              ) : (
                <Badge
                  variant="outline"
                  className={`${priorityColors[task.priority as keyof typeof priorityColors]}`}
                >
                  {priorityLabels[task.priority as keyof typeof priorityLabels]}
                </Badge>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="task-status" className="flex items-center gap-1">
                <Clock className="h-3 w-3" />
                Status
              </Label>
              {isEditing ? (
                <Select value={status} onValueChange={setStatus}>
                  <SelectTrigger id="task-status">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="open">Open</SelectItem>
                    <SelectItem value="in_progress">In Progress</SelectItem>
                    <SelectItem value="done">Done</SelectItem>
                  </SelectContent>
                </Select>
              ) : (
                <Badge variant="secondary" className="capitalize">
                  {task.status.replace('_', ' ')}
                </Badge>
              )}
            </div>
          </div>

          {/* Color */}
          {isEditing && (
            <div className="space-y-2">
              <Label className="flex items-center gap-1">
                <Palette className="h-3 w-3" />
                Color
              </Label>
              <div className="flex flex-wrap gap-2">
                {PRESET_COLORS.map((color) => (
                  <button
                    key={color}
                    onClick={() => setSelectedColor(color)}
                    className={`w-7 h-7 rounded-full border-2 transition-all ${
                      selectedColor === color ? 'border-foreground scale-110' : 'border-transparent'
                    }`}
                    style={{ backgroundColor: color }}
                  />
                ))}
              </div>
            </div>
          )}

          {/* Created At */}
          <div className="space-y-2">
            <Label className="flex items-center gap-1 text-muted-foreground">
              <Calendar className="h-3 w-3" />
              Created At
            </Label>
            <p className="text-xs text-muted-foreground">
              {new Date(task.created_at).toLocaleString()}
            </p>
          </div>
        </div>

        <DialogFooter className="gap-2">
          {isEditing ? (
            <>
              <Button variant="outline" onClick={() => setIsEditing(false)}>
                Cancel
              </Button>
              <Button onClick={handleSave} disabled={!title.trim()}>
                Save Changes
              </Button>
            </>
          ) : (
            <>
              <Button variant="outline" onClick={handleClose}>
                Close
              </Button>
              {!isReadOnly && (
                <Button onClick={() => setIsEditing(true)}>
                  Edit Task
                </Button>
              )}
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
