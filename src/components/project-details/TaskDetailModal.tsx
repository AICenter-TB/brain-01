import React, { useState, useCallback } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Progress } from "@/components/ui/progress";
import { Separator } from "@/components/ui/separator";
import { secureClient } from "@/lib/secureClient";
import { toast } from "sonner";
import { format } from "date-fns";
import { cn } from "@/lib/utils";
import type { ProjectTask } from "@/hooks/useProjectDetails";
import {
  CalendarIcon, Clock, Play, Eye, Pencil, CheckCircle2, Loader2, RotateCcw,
  Brain, FileText, Upload, User, Timer, Save, X, UserPlus, Users
} from "lucide-react";

const STATUS_OPTIONS = [
  { value: "not_started", label: "Not Started", bg: "bg-muted", text: "text-muted-foreground" },
  { value: "in_progress", label: "In Progress", bg: "bg-blue-100 dark:bg-blue-900/30", text: "text-blue-700 dark:text-blue-400" },
  { value: "completed", label: "Completed", bg: "bg-green-100 dark:bg-green-900/30", text: "text-green-700 dark:text-green-400" },
  { value: "delayed", label: "Delayed", bg: "bg-amber-100 dark:bg-amber-900/30", text: "text-amber-700 dark:text-amber-400" },
  { value: "blocked", label: "Blocked", bg: "bg-red-100 dark:bg-red-900/30", text: "text-red-700 dark:text-red-400" },
];

interface TaskDetailModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  task: ProjectTask | null;
  teamMembers: any[];
  agentDocs: any[];
  projectId: string;
  onRunTask: (task: ProjectTask) => void;
  onUpdateTaskStatus: (taskId: string, status: string) => void;
  updatingTaskId: string | null;
  onViewDoc: (doc: any) => void;
  onEditDoc: (doc: any) => void;
  onApproveDoc: (doc: any) => void;
  approvingDocId: string | null;
  onRefresh: () => void;
  onAssignMembers?: (taskId: string, taskName: string, currentAssigneeIds: string[]) => void;
  canEditProject?: boolean;
}

export function TaskDetailModal({
  open, onOpenChange, task, teamMembers, agentDocs, projectId,
  onRunTask, onUpdateTaskStatus, updatingTaskId, onViewDoc, onEditDoc, onApproveDoc,
  approvingDocId, onRefresh, onAssignMembers, canEditProject = true
}: TaskDetailModalProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [saving, setSaving] = useState(false);

  // Edit form state
  const [editName, setEditName] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editEstimatedTime, setEditEstimatedTime] = useState("");
  const [editAssigneeId, setEditAssigneeId] = useState("");
  const [editStartDate, setEditStartDate] = useState<Date | undefined>();
  const [editEndDate, setEditEndDate] = useState<Date | undefined>();

  const startEditing = useCallback(() => {
    if (!task) return;
    setEditName(task.name);
    setEditDescription(task.description || "");
    setEditEstimatedTime(task.estimated_time || "");
    setEditAssigneeId(task.assignee_id || "");
    setEditStartDate(task.start_date ? new Date(task.start_date) : undefined);
    setEditEndDate(task.end_date ? new Date(task.end_date) : undefined);
    setIsEditing(true);
  }, [task]);

  const handleSave = async () => {
    if (!task) return;
    setSaving(true);
    try {
      const { error } = await secureClient
        .from("project_tasks")
        .eq("id", task.id)
        .update({
          name: editName.trim(),
          description: editDescription.trim() || null,
          estimated_time: editEstimatedTime.trim() || null,
          assignee_id: editAssigneeId || null,
          start_date: editStartDate ? editStartDate.toISOString().split("T")[0] : null,
          end_date: editEndDate ? editEndDate.toISOString().split("T")[0] : null,
        });

      if (error) throw error;
      toast.success("Task updated successfully");
      setIsEditing(false);
      onRefresh();
    } catch (err) {
      console.error("Error updating task:", err);
      toast.error("Failed to update task");
    } finally {
      setSaving(false);
    }
  };

  if (!task) return null;

  // Match docs by the task's template agent (primary) or by name fallback (legacy).
  // The previous filter compared agent name with task name and almost never matched.
  const relatedDocs = agentDocs.filter((d) => {
    if (task.template_agent_id && d.agent_id === task.template_agent_id) return true;
    if (d.agent_name && d.agent_name === task.name) return true;
    if (d.title && d.title.toLowerCase().includes(task.name.toLowerCase())) return true;
    return false;
  });

  const currentStatusConfig = STATUS_OPTIONS.find((s) => s.value === task.status) || STATUS_OPTIONS[0];
  const isUpdating = updatingTaskId === task.id;

  const assignee = teamMembers.find((m) => m.profile_id === task.assignee_id || m.id === task.assignee_id || m.email === task.assignee_id);

  // All assignees from assignee_ids[] join table (preferred). Fallback to legacy single assignee_id.
  const allAssigneeIds: string[] = (task.assignee_ids && task.assignee_ids.length > 0)
    ? task.assignee_ids
    : (task.assignee_id ? [task.assignee_id] : []);
  const assignedMembers = allAssigneeIds
    .map((uid) => teamMembers.find((m) => m.profile_id === uid || m.id === uid || m.email === uid))
    .filter(Boolean);

  const statusProgress =
    task.status === "completed" ? 100 :
    task.status === "in_progress" ? 50 : 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex items-center justify-between">
            <DialogTitle className="text-xl">{isEditing ? "Edit Task" : task.name}</DialogTitle>
            <div className="flex items-center gap-2">
              {task.is_plus && (
                <Badge variant="outline" className="border-primary/30 text-primary text-xs">Plus</Badge>
              )}
              <Badge className={`${currentStatusConfig.bg} ${currentStatusConfig.text} border-0 gap-1`}>
                {currentStatusConfig.label}
              </Badge>
            </div>
          </div>
        </DialogHeader>

        {/* Status progress bar */}
        <div className="space-y-1">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Progress</span>
            <span>{statusProgress}%</span>
          </div>
          <Progress value={statusProgress} className="h-2" />
        </div>

        <Separator />

        {isEditing ? (
          /* ─── Edit Mode ─── */
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="task-name">Task Name</Label>
              <Input id="task-name" value={editName} onChange={(e) => setEditName(e.target.value)} maxLength={200} />
            </div>

            <div className="space-y-2">
              <Label htmlFor="task-desc">Description</Label>
              <Textarea id="task-desc" value={editDescription} onChange={(e) => setEditDescription(e.target.value)}
                rows={3} maxLength={1000} placeholder="Describe the task..." />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="task-est">Estimated Duration</Label>
                <Input id="task-est" value={editEstimatedTime} onChange={(e) => setEditEstimatedTime(e.target.value)}
                  placeholder="e.g., 30 minutes, 2 hours" />
              </div>
              <div className="space-y-2">
                <Label>Assigned User</Label>
                <Select value={editAssigneeId} onValueChange={setEditAssigneeId}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select member" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="unassigned">Unassigned</SelectItem>
                    {teamMembers.map((m: any) => (
                      <SelectItem key={m.id || m.email} value={m.id || m.email}>
                        {m.nome || m.email}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Start Date</Label>
                <Popover>
                  <PopoverTrigger asChild>
                    <Button variant="outline" className={cn("w-full justify-start text-left font-normal",
                      !editStartDate && "text-muted-foreground")}>
                      <CalendarIcon className="mr-2 h-4 w-4" />
                      {editStartDate ? format(editStartDate, "PPP") : "Pick a date"}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0" align="start">
                    <Calendar mode="single" selected={editStartDate} onSelect={setEditStartDate}
                      initialFocus className={cn("p-3 pointer-events-auto")} />
                  </PopoverContent>
                </Popover>
              </div>
              <div className="space-y-2">
                <Label>End Date</Label>
                <Popover>
                  <PopoverTrigger asChild>
                    <Button variant="outline" className={cn("w-full justify-start text-left font-normal",
                      !editEndDate && "text-muted-foreground")}>
                      <CalendarIcon className="mr-2 h-4 w-4" />
                      {editEndDate ? format(editEndDate, "PPP") : "Pick a date"}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0" align="start">
                    <Calendar mode="single" selected={editEndDate} onSelect={setEditEndDate}
                      initialFocus className={cn("p-3 pointer-events-auto")} />
                  </PopoverContent>
                </Popover>
              </div>
            </div>

            <div className="flex items-center gap-2 justify-end">
              <Button variant="ghost" onClick={() => setIsEditing(false)} disabled={saving}>
                <X className="h-4 w-4 mr-1" /> Cancel
              </Button>
              <Button onClick={handleSave} disabled={saving || !editName.trim()}>
                {saving ? <Loader2 className="h-4 w-4 animate-spin mr-1" /> : <Save className="h-4 w-4 mr-1" />}
                Save
              </Button>
            </div>
          </div>
        ) : (
          /* ─── View Mode ─── */
          <div className="space-y-5">
            {/* Info grid */}
            <div className="grid grid-cols-2 gap-4">
              {task.estimated_time && (
                <div className="flex items-center gap-2 text-sm">
                  <Timer className="h-4 w-4 text-muted-foreground" />
                  <div>
                    <p className="text-xs text-muted-foreground">Estimated Duration</p>
                    <p className="font-medium">{task.estimated_time}</p>
                  </div>
                </div>
              )}
              <div className="flex items-start gap-2 text-sm col-span-2">
                <Users className="h-4 w-4 text-muted-foreground mt-0.5" />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <p className="text-xs text-muted-foreground">
                      Assigned Members ({assignedMembers.length})
                    </p>
                    {canEditProject && onAssignMembers && (
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-6 px-2 text-[11px] gap-1 text-primary hover:text-primary hover:bg-primary/10"
                        onClick={() => onAssignMembers(task.id, task.name, allAssigneeIds)}
                      >
                        <UserPlus className="h-3 w-3" />
                        {assignedMembers.length > 0 ? "Manage" : "Add member"}
                      </Button>
                    )}
                  </div>
                  {assignedMembers.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {assignedMembers.map((m: any) => (
                        <div
                          key={m.id || m.email}
                          className="flex items-center gap-1.5 px-2 py-1 rounded-full bg-muted border border-border"
                        >
                          <Avatar className="h-4 w-4">
                            <AvatarImage src={m.foto_perfil} />
                            <AvatarFallback className="text-[7px] bg-primary/10 text-primary">
                              {(m.nome || m.display_name || m.email || "?")
                                .split(" ").map((n: string) => n[0]).join("").slice(0, 2).toUpperCase()}
                            </AvatarFallback>
                          </Avatar>
                          <span className="text-xs font-medium truncate max-w-[120px]">
                            {m.nome || m.display_name || m.email}
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-muted-foreground italic">No members assigned yet</p>
                  )}
                </div>
              </div>
              {task.start_date && (
                <div className="flex items-center gap-2 text-sm">
                  <CalendarIcon className="h-4 w-4 text-muted-foreground" />
                  <div>
                    <p className="text-xs text-muted-foreground">Start Date</p>
                    <p className="font-medium">{format(new Date(task.start_date), "PPP")}</p>
                  </div>
                </div>
              )}
              {task.end_date && (
                <div className="flex items-center gap-2 text-sm">
                  <CalendarIcon className="h-4 w-4 text-muted-foreground" />
                  <div>
                    <p className="text-xs text-muted-foreground">End Date</p>
                    <p className="font-medium">{format(new Date(task.end_date), "PPP")}</p>
                  </div>
                </div>
              )}
            </div>

            {task.description && (
              <>
                <Separator />
                <div>
                  <h4 className="text-sm font-semibold mb-1">Description</h4>
                  <p className="text-sm text-muted-foreground whitespace-pre-wrap">{task.description}</p>
                </div>
              </>
            )}

            {/* Action buttons */}
            <Separator />
            <div className="flex items-center gap-2 flex-wrap">
              <Button variant="outline" size="sm" onClick={startEditing} className="gap-1.5">
                <Save className="h-3.5 w-3.5" /> Edit Task
              </Button>

              {task.status === "not_started" && (
                <Button size="sm" onClick={() => onRunTask(task)} disabled={isUpdating} className="gap-1.5">
                  {isUpdating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
                  Start Task
                </Button>
              )}
              {task.status === "in_progress" && (
                <Button size="sm" variant="outline"
                  className="gap-1.5 border-green-300 text-green-700 hover:bg-green-50 dark:border-green-600 dark:text-green-400"
                  onClick={() => onUpdateTaskStatus(task.id, "completed")} disabled={isUpdating}>
                  {isUpdating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
                  Complete
                </Button>
              )}

              {/* Status selector for completed tasks */}
              {task.status === "completed" && (
                <Button size="sm" variant="ghost" className="gap-1.5 text-muted-foreground"
                  onClick={() => onUpdateTaskStatus(task.id, "in_progress")} disabled={isUpdating}>
                  <RotateCcw className="h-3.5 w-3.5" /> Reopen
                </Button>
              )}
            </div>

            {/* Documents section */}
            <Separator />
            <div>
              <h4 className="text-sm font-semibold mb-3 flex items-center gap-2">
                <FileText className="h-4 w-4" /> Documents ({relatedDocs.length})
              </h4>
              {relatedDocs.length > 0 ? (
                <div className="space-y-2">
                  {relatedDocs.map((doc: any) => (
                    <div key={doc.id} className="flex items-center justify-between text-sm p-3 rounded-lg bg-muted/50 border border-border group">
                      <button className="flex items-center gap-2 hover:text-primary transition-colors text-left"
                        onClick={() => onViewDoc(doc)}>
                        <FileText className="h-4 w-4 text-muted-foreground group-hover:text-primary" />
                        <span>{doc.title}</span>
                      </button>
                      <div className="flex items-center gap-2">
                        {doc.status === "approved" ? (
                          <Badge className="text-xs bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400 border-0 gap-1">
                            <CheckCircle2 className="h-3 w-3" /> Approved
                          </Badge>
                        ) : (
                          <Button size="sm" variant="outline"
                            className="h-7 text-xs gap-1 border-green-300 text-green-700 hover:bg-green-50 dark:border-green-600 dark:text-green-400"
                            onClick={() => onApproveDoc(doc)} disabled={approvingDocId === doc.id}>
                            {approvingDocId === doc.id ? <Loader2 className="h-3 w-3 animate-spin" /> : <CheckCircle2 className="h-3 w-3" />}
                            Approve
                          </Button>
                        )}
                        <Badge variant="outline" className="text-xs">{doc.document_type}</Badge>
                        <Button size="sm" variant="ghost" className="h-7 w-7 p-0" onClick={() => onViewDoc(doc)} title="View document">
                          <Eye className="h-3.5 w-3.5" />
                        </Button>
                        <Button size="sm" variant="ghost" className="h-7 w-7 p-0" onClick={() => onEditDoc(doc)} title="Edit document">
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground text-center py-4 bg-muted/30 rounded-lg">
                  No documents yet. Start the task to generate documents.
                </p>
              )}
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
