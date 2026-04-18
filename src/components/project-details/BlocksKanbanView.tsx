import React, { useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Progress } from "@/components/ui/progress";
import { ScrollArea, ScrollBar } from "@/components/ui/scroll-area";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { secureClient } from "@/lib/secureClient";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { format } from "date-fns";
import type { ProjectDeliverable, ProjectTask } from "@/hooks/useProjectDetails";
import {
  Plus, Layers, Bot, Sparkles, Clock, Loader2, CheckCircle2,
  AlertTriangle, Trash2, MoreVertical, Play, UserPlus, Users, CalendarIcon, Pencil
} from "lucide-react";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const COLORS = [
  '#EF4444', '#F97316', '#EAB308', '#22C55E', '#14B8A6',
  '#3B82F6', '#6366F1', '#A855F7', '#EC4899', '#F43F5E',
];
function pickColor(i: number, c?: string | null) { return c || COLORS[i % COLORS.length]; }

function statusMeta(status?: string) {
  switch (status) {
    case 'completed':
      return { label: 'Done', icon: CheckCircle2, className: 'text-green-600 dark:text-green-400 bg-green-50 dark:bg-green-950/30 border-green-200/60 dark:border-green-900/60' };
    case 'in_progress':
      return { label: 'Running', icon: Loader2, className: 'text-primary bg-primary/10 border-primary/20', spin: true };
    case 'delayed':
      return { label: 'Delayed', icon: AlertTriangle, className: 'text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/30 border-amber-200/60' };
    case 'blocked':
      return { label: 'Blocked', icon: AlertTriangle, className: 'text-destructive bg-destructive/10 border-destructive/20' };
    default:
      return { label: 'Idle', icon: Clock, className: 'text-muted-foreground bg-muted/50 border-border' };
  }
}

interface BlocksKanbanViewProps {
  blocks: ProjectDeliverable[];
  teamMembers: any[];
  canExecuteTasks: boolean;
  canEditProject: boolean;
  onTaskClick: (task: ProjectTask) => void;
  onRunTask: (task: ProjectTask) => void;
  onAddTask: (blockId: string, blockName: string) => void;
  onAssignMembers: (
    type: 'deliverable' | 'task',
    id: string,
    name: string,
    currentAssigneeIds: string[]
  ) => void;
  onAddBlock: () => void;
  onDeleteBlock?: (blockId: string, blockName: string) => void;
  updatingTaskId?: string | null;
}

export function BlocksKanbanView({
  blocks,
  teamMembers,
  canExecuteTasks,
  canEditProject,
  onTaskClick,
  onRunTask,
  onAddTask,
  onAssignMembers,
  onAddBlock,
  onDeleteBlock,
  updatingTaskId,
}: BlocksKanbanViewProps) {
  const queryClient = useQueryClient();
  const [savingDateBlockId, setSavingDateBlockId] = useState<string | null>(null);
  const [renameTarget, setRenameTarget] = useState<{ id: string; name: string } | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [renaming, setRenaming] = useState(false);

  const sortedBlocks = useMemo(
    () => [...blocks].sort((a, b) => (a.order || 0) - (b.order || 0)),
    [blocks]
  );

  const handleSaveDueDate = async (blockId: string, value: string) => {
    setSavingDateBlockId(blockId);
    try {
      const { error } = await secureClient
        .from('project_deliverables')
        .eq('id', blockId)
        .update({ due_date: value || null });
      if (error) throw error;
      toast.success('Block date updated');
      queryClient.invalidateQueries({ queryKey: ['project-details'] });
    } catch (err: any) {
      toast.error(err.message || 'Failed to update date');
    } finally {
      setSavingDateBlockId(null);
    }
  };

  const openRename = (id: string, name: string) => {
    setRenameTarget({ id, name });
    setRenameValue(name);
  };

  const handleSaveRename = async () => {
    if (!renameTarget) return;
    const newName = renameValue.trim();
    if (!newName) {
      toast.error('Block name is required');
      return;
    }
    if (newName === renameTarget.name) {
      setRenameTarget(null);
      return;
    }
    setRenaming(true);
    try {
      const { error } = await secureClient
        .from('project_deliverables')
        .eq('id', renameTarget.id)
        .update({ name: newName });
      if (error) throw error;
      toast.success('Block renamed');
      queryClient.invalidateQueries({ queryKey: ['project-details'] });
      setRenameTarget(null);
    } catch (err: any) {
      toast.error(err.message || 'Failed to rename block');
    } finally {
      setRenaming(false);
    }
  };

  if (sortedBlocks.length === 0) {
    return (
      <div className="rounded-2xl border-2 border-dashed border-border py-16 px-6 text-center">
        <div className="w-14 h-14 rounded-full bg-primary/10 flex items-center justify-center mx-auto mb-4">
          <Layers className="w-7 h-7 text-primary" />
        </div>
        <h3 className="text-base font-semibold text-foreground mb-1">No blocks yet</h3>
        <p className="text-sm text-muted-foreground max-w-sm mx-auto mb-5">
          Create your first execution block to start organizing tasks for this project.
        </p>
        <Button onClick={onAddBlock} className="gap-1.5">
          <Plus className="w-4 h-4" />
          Add Block
        </Button>
      </div>
    );
  }

  return (
    <ScrollArea className="w-full whitespace-nowrap">
      <div className="flex items-stretch gap-4 pb-4 min-h-[400px]">
        {sortedBlocks.map((block, idx) => {
          const color = pickColor(idx, block.color);
          const tasks = block.project_tasks || [];
          const completed = tasks.filter(t => t.status === 'completed').length;
          const progress = tasks.length > 0 ? Math.round((completed / tasks.length) * 100) : 0;
          const blockAssignees = (block.assignee_ids || [])
            .map(uid => teamMembers.find(m => m.profile_id === uid || m.id === uid || m.email === uid))
            .filter(Boolean);

          return (
            <div
              key={block.id}
              className="flex flex-col w-[320px] shrink-0 rounded-xl border border-border bg-card shadow-sm overflow-hidden whitespace-normal"
            >
              {/* Block Header */}
              <div
                className="px-4 py-3 border-b border-border/60"
                style={{
                  background: `linear-gradient(180deg, ${color}10 0%, transparent 100%)`,
                  borderTop: `3px solid ${color}`,
                }}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    <div
                      className="w-6 h-6 rounded-md flex items-center justify-center shrink-0"
                      style={{ backgroundColor: `${color}25` }}
                    >
                      <Layers className="w-3.5 h-3.5" style={{ color }} />
                    </div>
                    <h4 className="text-sm font-semibold text-foreground flex-1 break-words leading-snug">
                      {block.name}
                    </h4>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <Badge variant="secondary" className="text-[10px] h-5 px-1.5">
                      {tasks.length}
                    </Badge>
                    {canEditProject && (
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button size="icon" variant="ghost" className="h-6 w-6">
                            <MoreVertical className="w-3.5 h-3.5" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-44">
                          <DropdownMenuItem
                            onClick={() => onAssignMembers(
                              'deliverable',
                              block.id,
                              block.name,
                              block.assignee_ids || []
                            )}
                          >
                            <Users className="w-3.5 h-3.5 mr-2" />
                            Assign members
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => openRename(block.id, block.name)}>
                            <Pencil className="w-3.5 h-3.5 mr-2" />
                            Edit name
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => onAddTask(block.id, block.name)}>
                            <Plus className="w-3.5 h-3.5 mr-2" />
                            Add task
                          </DropdownMenuItem>
                          {onDeleteBlock && (
                            <>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem
                                className="text-destructive focus:text-destructive"
                                onClick={() => onDeleteBlock(block.id, block.name)}
                              >
                                <Trash2 className="w-3.5 h-3.5 mr-2" />
                                Delete block
                              </DropdownMenuItem>
                            </>
                          )}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    )}
                  </div>
                </div>

                {/* Block progress + assignees + due date */}
                <div className="mt-2 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <Progress value={progress} className="h-1.5 flex-1" />
                    <span className="text-[10px] text-muted-foreground font-medium tabular-nums">
                      {progress}%
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    {blockAssignees.length > 0 ? (
                      <div className="flex -space-x-1.5">
                        {blockAssignees.slice(0, 4).map((m: any) => (
                          <Avatar key={m.id || m.email} className="h-5 w-5 border border-background">
                            <AvatarImage src={m.foto_perfil || undefined} alt={m.nome} />
                            <AvatarFallback className="text-[8px] bg-primary/10 text-primary">
                              {m.nome?.split(' ').map((n: string) => n[0]).join('').slice(0, 2).toUpperCase()}
                            </AvatarFallback>
                          </Avatar>
                        ))}
                        {blockAssignees.length > 4 && (
                          <div className="h-5 w-5 rounded-full bg-muted border border-background flex items-center justify-center text-[8px] font-medium text-muted-foreground">
                            +{blockAssignees.length - 4}
                          </div>
                        )}
                      </div>
                    ) : <span />}

                    {/* Due date */}
                    <Popover>
                      <PopoverTrigger asChild>
                        <button
                          type="button"
                          disabled={!canEditProject}
                          className={cn(
                            "flex items-center gap-1 text-[10px] font-medium px-1.5 py-0.5 rounded-md border transition-colors",
                            block.due_date
                              ? "border-primary/30 bg-primary/5 text-primary hover:bg-primary/10"
                              : "border-dashed border-border text-muted-foreground hover:border-primary/40 hover:text-foreground",
                            !canEditProject && "opacity-60 cursor-not-allowed"
                          )}
                        >
                          {savingDateBlockId === block.id ? (
                            <Loader2 className="w-2.5 h-2.5 animate-spin" />
                          ) : (
                            <CalendarIcon className="w-2.5 h-2.5" />
                          )}
                          {block.due_date
                            ? format(new Date(block.due_date + "T00:00:00"), "MMM d, yy")
                            : "Set date"}
                        </button>
                      </PopoverTrigger>
                      <PopoverContent className="w-auto p-3 bg-popover" align="end">
                        <div className="space-y-2">
                          <p className="text-xs font-medium text-foreground px-1">Block due date</p>
                          <Calendar
                            mode="single"
                            selected={block.due_date ? new Date(block.due_date + "T00:00:00") : undefined}
                            onSelect={(date) => {
                              if (!date) return;
                              const yyyy = date.getFullYear();
                              const mm = String(date.getMonth() + 1).padStart(2, "0");
                              const dd = String(date.getDate()).padStart(2, "0");
                              handleSaveDueDate(block.id, `${yyyy}-${mm}-${dd}`);
                            }}
                            initialFocus
                            className={cn("p-0 pointer-events-auto")}
                          />
                          {block.due_date && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              className="h-7 w-full text-xs text-destructive hover:text-destructive"
                              onClick={() => handleSaveDueDate(block.id, "")}
                            >
                              Clear date
                            </Button>
                          )}
                        </div>
                      </PopoverContent>
                    </Popover>
                  </div>
                </div>
              </div>

              {/* Tasks list */}
              <div className="flex-1 p-2.5 space-y-2 max-h-[60vh] overflow-y-auto">
                {tasks.length === 0 ? (
                  <button
                    onClick={() => canEditProject && onAddTask(block.id, block.name)}
                    disabled={!canEditProject}
                    className="w-full rounded-lg border-2 border-dashed border-border py-6 text-center text-xs text-muted-foreground hover:border-primary/40 hover:text-foreground transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <Plus className="w-4 h-4 mx-auto mb-1 opacity-60" />
                    No tasks yet
                  </button>
                ) : (
                  tasks
                    .slice()
                    .sort((a, b) => (a.order || 0) - (b.order || 0))
                    .map((task) => {
                      const meta = statusMeta(task.status);
                      const StatusIcon = meta.icon;
                      const taskAssignees = (task.assignee_ids || [])
                        .map(uid => teamMembers.find(m => m.profile_id === uid || m.id === uid || m.email === uid))
                        .filter(Boolean);
                      const isUpdating = updatingTaskId === task.id;
                      const taskColor = task.color || color;

                      return (
                        <div
                          key={task.id}
                          className={cn(
                            "group rounded-lg border bg-card hover:shadow-md transition-all cursor-pointer",
                            "border-border hover:border-primary/40",
                            isUpdating && "opacity-60 pointer-events-none"
                          )}
                          onClick={() => onTaskClick(task)}
                          style={{ borderLeftWidth: 3, borderLeftColor: taskColor }}
                        >
                          <div className="p-2.5 space-y-2">
                            {/* Title row */}
                            <div className="flex items-start gap-2">
                              <div
                                className="w-7 h-7 rounded-md flex items-center justify-center shrink-0"
                                style={{ backgroundColor: `${taskColor}20` }}
                              >
                                <Bot className="w-3.5 h-3.5" style={{ color: taskColor }} />
                              </div>
                              <div className="flex-1 min-w-0">
                                <p className="text-xs font-semibold text-foreground line-clamp-2 leading-snug">
                                  {task.name}
                                </p>
                                {task.description && (
                                  <p className="text-[10px] text-muted-foreground line-clamp-1 mt-0.5">
                                    {task.description}
                                  </p>
                                )}
                              </div>
                              {task.is_plus && (
                                <Badge variant="outline" className="text-[8px] h-4 px-1 border-amber-500/40 text-amber-600 dark:text-amber-400 shrink-0 gap-0.5">
                                  <Sparkles className="w-2 h-2" />
                                  Plus
                                </Badge>
                              )}
                            </div>

                            {/* Footer row: status + assignees + run */}
                            <div className="flex items-center justify-between gap-2">
                              <Badge
                                variant="outline"
                                className={cn(
                                  "text-[9px] h-4 px-1.5 gap-0.5 font-normal border",
                                  meta.className
                                )}
                              >
                                <StatusIcon className={cn("w-2.5 h-2.5", meta.spin && "animate-spin")} />
                                {meta.label}
                              </Badge>

                              <div className="flex items-center gap-1.5">
                                {taskAssignees.length > 0 && (
                                  <div className="flex -space-x-1">
                                    {taskAssignees.slice(0, 3).map((m: any) => (
                                      <Avatar key={m.id || m.email} className="h-4 w-4 border border-background">
                                        <AvatarImage src={m.foto_perfil || undefined} alt={m.nome} />
                                        <AvatarFallback className="text-[7px] bg-primary/10 text-primary">
                                          {m.nome?.split(' ').map((n: string) => n[0]).join('').slice(0, 2).toUpperCase()}
                                        </AvatarFallback>
                                      </Avatar>
                                    ))}
                                    {taskAssignees.length > 3 && (
                                      <div className="h-4 w-4 rounded-full bg-muted border border-background flex items-center justify-center text-[7px] font-medium text-muted-foreground">
                                        +{taskAssignees.length - 3}
                                      </div>
                                    )}
                                  </div>
                                )}
                                {canEditProject && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      onAssignMembers('task', task.id, task.name, task.assignee_ids || []);
                                    }}
                                    className="h-4 w-4 rounded-full bg-muted hover:bg-primary/20 hover:text-primary flex items-center justify-center text-muted-foreground transition-colors"
                                    title={taskAssignees.length > 0 ? "Manage members" : "Assign members"}
                                  >
                                    <UserPlus className="w-2.5 h-2.5" />
                                  </button>
                                )}

                                {canExecuteTasks && task.status !== 'completed' && task.template_agent_id && (
                                  <Button
                                    size="icon"
                                    variant="ghost"
                                    className="h-5 w-5 opacity-0 group-hover:opacity-100 transition-opacity"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      onRunTask(task);
                                    }}
                                    title="Run task"
                                  >
                                    {isUpdating ? (
                                      <Loader2 className="w-3 h-3 animate-spin" />
                                    ) : (
                                      <Play className="w-3 h-3" />
                                    )}
                                  </Button>
                                )}
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })
                )}

                {/* Add task button at bottom */}
                {canEditProject && tasks.length > 0 && (
                  <button
                    type="button"
                    onClick={() => onAddTask(block.id, block.name)}
                    className="w-full mt-1 flex items-center justify-center gap-1.5 py-1.5 text-[11px] font-medium text-muted-foreground hover:text-primary hover:bg-primary/5 rounded-md transition-colors"
                  >
                    <Plus className="w-3 h-3" />
                    Add task
                  </button>
                )}
              </div>
            </div>
          );
        })}

        {/* Add block column */}
        {canEditProject && (
          <button
            type="button"
            onClick={onAddBlock}
            className="flex flex-col items-center justify-center w-[280px] shrink-0 rounded-xl border-2 border-dashed border-border hover:border-primary/40 hover:bg-primary/5 transition-colors text-muted-foreground hover:text-primary py-12"
          >
            <Plus className="w-6 h-6 mb-2" />
            <span className="text-sm font-medium">Add Block</span>
          </button>
        )}
      </div>
      <ScrollBar orientation="horizontal" />

      {/* Rename block dialog */}
      <Dialog open={!!renameTarget} onOpenChange={(o) => !o && setRenameTarget(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Pencil className="h-4 w-4 text-primary" />
              Rename block
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="rename-block">Block name</Label>
            <Input
              id="rename-block"
              value={renameValue}
              onChange={(e) => setRenameValue(e.target.value)}
              maxLength={120}
              autoFocus
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !renaming) handleSaveRename();
              }}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRenameTarget(null)} disabled={renaming}>
              Cancel
            </Button>
            <Button onClick={handleSaveRename} disabled={renaming || !renameValue.trim()}>
              {renaming ? <Loader2 className="h-4 w-4 animate-spin mr-1.5" /> : null}
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </ScrollArea>
  );
}
