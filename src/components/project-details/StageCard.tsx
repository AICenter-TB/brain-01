import React, { useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import type { ProjectDeliverable, ProjectTask } from "@/hooks/useProjectDetails";
import { format } from "date-fns";
import {
  ChevronDown, Plus, Upload, Layers, Clock, Play, Eye, Pencil,
  CheckCircle2, Loader2, RotateCcw, Brain, FileText, Download, Trash2,
  ListChecks, Target, CalendarIcon, AlertCircle, UserPlus
} from "lucide-react";

// ─── Color palette ───
const COLORS = [
  '#EF4444', '#F97316', '#EAB308', '#22C55E', '#14B8A6',
  '#3B82F6', '#6366F1', '#A855F7', '#EC4899', '#F43F5E',
];
function getColor(i: number, c?: string | null) {
  return c || COLORS[i % COLORS.length];
}

// ─── Task/Agent Card inside Stage ───
function TaskAgentCard({ task, projectId, agentDocs, teamMembers, onRunTask, onUpdateStatus, isUpdating, onViewDoc, onEditDoc, onApproveDoc, approvingDocId, onTaskClick, onAssignMembers, canExecuteTasks = true, onUploadTaskDocument, taskFiles = [] }: {
  task: ProjectTask; projectId: string; agentDocs: any[]; teamMembers: any[];
  onRunTask: (task: ProjectTask) => void;
  onUpdateStatus: (taskId: string, status: string) => void;
  isUpdating: boolean;
  onViewDoc: (doc: any) => void;
  onEditDoc: (doc: any) => void;
  onApproveDoc: (doc: any) => void;
  approvingDocId: string | null;
  onTaskClick?: (task: ProjectTask) => void;
  onAssignMembers?: (targetType: "deliverable" | "task", targetId: string, targetName: string, currentAssigneeIds: string[]) => void;
  canExecuteTasks?: boolean;
  onUploadTaskDocument?: (taskId: string) => void;
  taskFiles?: any[];
}) {
  const [expanded, setExpanded] = useState(false);
  const taskAssigneeIds = task.assignee_ids && task.assignee_ids.length > 0
    ? task.assignee_ids
    : task.assignee_id ? [task.assignee_id] : [];
  const taskAssignees = taskAssigneeIds.map(id => teamMembers.find(m => m.profile_id === id || m.id === id || m.email === id)).filter(Boolean);
  const relatedDocs = agentDocs.filter(d => d.agent_name === task.name || d.title?.includes(task.name));
  const hasDocuments = relatedDocs.length > 0;

  const statusConfig: Record<string, { bg: string; text: string; icon: React.ReactNode }> = {
    completed: { bg: 'bg-green-100 dark:bg-green-900/30', text: 'text-green-700 dark:text-green-400', icon: <CheckCircle2 className="h-3 w-3" /> },
    in_progress: { bg: 'bg-blue-100 dark:bg-blue-900/30', text: 'text-blue-700 dark:text-blue-400', icon: <Loader2 className="h-3 w-3 animate-spin" /> },
    not_started: { bg: 'bg-muted', text: 'text-muted-foreground', icon: <Clock className="h-3 w-3" /> },
    delayed: { bg: 'bg-amber-100 dark:bg-amber-900/30', text: 'text-amber-700 dark:text-amber-400', icon: <Clock className="h-3 w-3" /> },
    blocked: { bg: 'bg-red-100 dark:bg-red-900/30', text: 'text-red-700 dark:text-red-400', icon: <AlertCircle className="h-3 w-3" /> },
  };
  const currentStatus = statusConfig[task.status] || statusConfig.not_started;

  return (
    <div className={`rounded-lg border overflow-hidden transition-all ${
      task.status === 'completed' ? 'border-green-200 dark:border-green-800 bg-green-50/50 dark:bg-green-950/20' : 'border-border bg-card'
    }`}>
      <div className="p-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <div className={`w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 ${
            task.status === 'completed' ? 'bg-green-100 dark:bg-green-900/40' : 'bg-primary/10'
          }`}>
            {task.status === 'completed' ?
              <CheckCircle2 className="h-4 w-4 text-green-600 dark:text-green-400" /> :
              <Brain className="h-4 w-4 text-primary" />
            }
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <button onClick={() => onTaskClick?.(task)} className="font-medium text-sm hover:text-primary transition-colors text-left">
                {task.name}
              </button>
              {task.is_plus && <Badge variant="outline" className="text-[10px] px-1.5 py-0 border-primary/30 text-primary">Plus</Badge>}
              {task.estimated_time && (
                <span className="text-[10px] text-muted-foreground flex items-center gap-0.5">
                  <Clock className="h-3 w-3" /> {task.estimated_time}
                </span>
              )}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2 flex-shrink-0">
          {/* Task assignees */}
          <div className="flex items-center -space-x-1">
            {taskAssignees.slice(0, 2).map((m: any, i: number) => (
              <Avatar key={i} className="h-6 w-6 border-2 border-card" title={m.nome || m.display_name}>
                <AvatarImage src={m.foto_perfil} alt={m.nome} />
                <AvatarFallback className="text-[9px] bg-primary/10 text-primary">
                  {(m.nome || m.display_name || '?').split(' ').map((n: string) => n[0]).join('').slice(0, 2).toUpperCase()}
                </AvatarFallback>
              </Avatar>
            ))}
            {taskAssignees.length > 2 && (
              <span className="h-6 w-6 rounded-full bg-muted border-2 border-card flex items-center justify-center text-[9px] font-semibold text-muted-foreground">
                +{taskAssignees.length - 2}
              </span>
            )}
            <button
              onClick={() => onAssignMembers?.("task", task.id, task.name, taskAssigneeIds)}
              className="h-6 w-6 rounded-full bg-muted border-2 border-card flex items-center justify-center hover:bg-primary/10 transition-colors"
              title="Add member to task"
            >
              <UserPlus className="h-3 w-3 text-muted-foreground" />
            </button>
          </div>

          <Badge className={`text-[10px] ${currentStatus.bg} ${currentStatus.text} border-0 gap-1`}>
            {currentStatus.icon}
            {task.status === 'not_started' ? 'Not Started' : task.status || 'not_started'}
          </Badge>

          {/* Action buttons */}
          <Button size="sm" variant="default" className="h-7 text-xs gap-1.5"
            onClick={() => onRunTask(task)} disabled={isUpdating || !canExecuteTasks}
            title={!canExecuteTasks ? "You don't have permission to execute tasks" : undefined}>
            {isUpdating ? <Loader2 className="h-3 w-3 animate-spin" /> : <Play className="h-3 w-3" />}
            Run Task
          </Button>
          {task.status === 'in_progress' && (
            <Button size="sm" variant="outline" className="h-7 text-xs gap-1 border-green-300 text-green-700 hover:bg-green-50 dark:border-green-600 dark:text-green-400 dark:hover:bg-green-950/30"
              onClick={() => onUpdateStatus(task.id, 'completed')} disabled={isUpdating || !canExecuteTasks}
              title={!canExecuteTasks ? "You don't have permission to execute tasks" : undefined}>
              {isUpdating ? <Loader2 className="h-3 w-3 animate-spin" /> : <CheckCircle2 className="h-3 w-3" />}
              Complete
            </Button>
          )}
          {task.status === 'completed' && (
            <Button size="sm" variant="ghost" className="h-7 text-xs gap-1 text-muted-foreground"
              onClick={() => onUpdateStatus(task.id, 'in_progress')} disabled={isUpdating || !canExecuteTasks}
              title={!canExecuteTasks ? "You don't have permission to execute tasks" : undefined}>
              <RotateCcw className="h-3 w-3" /> Reopen
            </Button>
          )}
          {hasDocuments && (
            <Button size="sm" variant="ghost" className="h-7 text-xs gap-1 text-muted-foreground"
              onClick={() => setExpanded(!expanded)}>
              <FileText className="h-3 w-3" /> {relatedDocs.length} doc{relatedDocs.length > 1 ? 's' : ''}
            </Button>
          )}
          {onUploadTaskDocument && (
            <Button size="sm" variant="ghost" className="h-7 text-xs gap-1 text-muted-foreground"
              onClick={() => onUploadTaskDocument(task.id)} title="Upload document">
              <Upload className="h-3 w-3" />
            </Button>
          )}

          <button onClick={() => setExpanded(!expanded)}
            className="p-1 rounded hover:bg-muted">
            <ChevronDown className={`h-4 w-4 text-muted-foreground transition-transform ${expanded ? 'rotate-180' : ''}`} />
          </button>
        </div>
      </div>

      {task.description && (
        <p className="text-xs text-muted-foreground px-3 pb-2 ml-10">{task.description}</p>
      )}

      {expanded && (
        <div className="border-t border-border px-3 py-2 space-y-1.5 bg-muted/30">
          {relatedDocs.length > 0 ? relatedDocs.map((doc: any) => (
            <div key={doc.id} className="flex items-center justify-between text-xs p-2 rounded bg-background border border-border group">
              <button className="flex items-center gap-2 hover:text-primary transition-colors text-left"
                onClick={() => onViewDoc(doc)}>
                <FileText className="h-3.5 w-3.5 text-muted-foreground group-hover:text-primary" />
                <span>{doc.title}</span>
              </button>
              <div className="flex items-center gap-2">
                {doc.status === 'approved' ? (
                  <Badge className="text-[9px] bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400 border-0 gap-1">
                    <CheckCircle2 className="h-3 w-3" /> Approved
                  </Badge>
                ) : (
                  <Button size="sm" variant="outline"
                    className="h-6 text-[10px] gap-1 border-green-300 text-green-700 hover:bg-green-50 dark:border-green-600 dark:text-green-400 dark:hover:bg-green-950/30"
                    onClick={() => onApproveDoc(doc)}
                    disabled={approvingDocId === doc.id}>
                    {approvingDocId === doc.id ? <Loader2 className="h-3 w-3 animate-spin" /> : <CheckCircle2 className="h-3 w-3" />}
                    Approve
                  </Button>
                )}
                <Badge variant="outline" className="text-[9px]">{doc.document_type}</Badge>
                <span className="text-muted-foreground">{new Date(doc.created_at).toLocaleDateString()}</span>
                <Button size="sm" variant="ghost" className="h-6 w-6 p-0" onClick={() => onViewDoc(doc)} title="View document">
                  <Eye className="h-3 w-3" />
                </Button>
                <Button size="sm" variant="ghost" className="h-6 w-6 p-0" onClick={() => onEditDoc(doc)} title="Edit document">
                  <Pencil className="h-3 w-3" />
                </Button>
              </div>
            </div>
          )) : (
            <p className="text-xs text-muted-foreground text-center py-2">No documents generated yet. Run the task to generate.</p>
          )}

          {/* Uploaded task files */}
          {taskFiles.length > 0 && (
            <div className="pt-2 border-t border-border mt-2">
              <p className="text-[10px] font-semibold text-muted-foreground mb-1 flex items-center gap-1">
                <Upload className="h-3 w-3" /> Uploaded Files ({taskFiles.length})
              </p>
              {taskFiles.map((file: any) => (
                <div key={file.id} className="flex items-center justify-between text-xs p-2 rounded bg-background border border-border">
                  <div className="flex items-center gap-2 min-w-0">
                    <FileText className="h-3.5 w-3.5 text-muted-foreground flex-shrink-0" />
                    <span className="truncate">{file.file_name}</span>
                    <span className="text-muted-foreground flex-shrink-0">
                      {file.file_size ? `${(file.file_size / 1024).toFixed(1)} KB` : ''}
                    </span>
                  </div>
                  <div className="flex items-center gap-1">
                    <span className="text-muted-foreground">{new Date(file.created_at).toLocaleDateString()}</span>
                    {file.file_url && (
                      <a href={file.file_url} target="_blank" rel="noopener noreferrer"
                        className="h-6 w-6 p-0 inline-flex items-center justify-center rounded hover:bg-muted transition-colors"
                        title="Download file">
                        <Download className="h-3 w-3 text-muted-foreground" />
                      </a>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Upload button inside expanded */}
          {onUploadTaskDocument && (
            <Button variant="outline" size="sm" className="h-7 text-xs gap-1.5 mt-1"
              onClick={() => onUploadTaskDocument(task.id)}>
              <Upload className="h-3 w-3" /> Upload Document
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

// ─── StageCard (formerly DeliverableCard) ───
export interface StageCardProps {
  deliverable: ProjectDeliverable;
  index: number;
  teamMembers: any[];
  projectId: string;
  agentDocs: any[];
  onRunTask: (task: ProjectTask) => void;
  onUpdateTaskStatus: (taskId: string, status: string) => void;
  updatingTaskId: string | null;
  canExecuteTasks?: boolean;
  onViewDoc: (doc: any) => void;
  onEditDoc: (doc: any) => void;
  onApproveDoc: (doc: any) => void;
  approvingDocId: string | null;
  onTaskClick?: (task: ProjectTask) => void;
  onAddTask?: (deliverableId: string, deliverableName: string) => void;
  onAssignMembers?: (targetType: "deliverable" | "task", targetId: string, targetName: string, currentAssigneeIds: string[]) => void;
  onUploadDocument?: (deliverableId: string) => void;
  onUploadTaskDocument?: (taskId: string) => void;
  onDeleteDeliverable?: (deliverableId: string, deliverableName: string) => void;
  projectFiles?: any[];
}

export function StageCard({
  deliverable, index, teamMembers, projectId, agentDocs,
  onRunTask, onUpdateTaskStatus, updatingTaskId, canExecuteTasks = true, onViewDoc, onEditDoc, onApproveDoc, approvingDocId, onTaskClick, onAddTask, onAssignMembers, onUploadDocument, onUploadTaskDocument, onDeleteDeliverable, projectFiles = []
}: StageCardProps) {
  const [expanded, setExpanded] = useState(false);
  const color = getColor(index, deliverable.color);
  const tasks = deliverable.project_tasks || [];
  const totalTasks = tasks.length;
  const completedTasks = tasks.filter(t => t.status === 'completed').length;
  const inProgressTasks = tasks.filter(t => t.status === 'in_progress').length;
  const plusTasks = tasks.filter(t => t.is_plus).length;
  const progress = deliverable.completion_percentage ?? (totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0);

  // Use assignee_ids from junction table, fallback to legacy assignee_id from tasks
  const deliverableAssigneeIds = deliverable.assignee_ids && deliverable.assignee_ids.length > 0
    ? deliverable.assignee_ids
    : [...new Set(tasks.map(t => t.assignee_id).filter(Boolean))] as string[];
  const assignees = deliverableAssigneeIds.map(id => teamMembers.find(m => m.profile_id === id || m.id === id || m.email === id)).filter(Boolean);

  const stageDocCount = agentDocs.filter(d =>
    tasks.some(t => d.agent_name === t.name || d.title?.includes(t.name))
  ).length;

  const deliverableStatus = deliverable.status || (totalTasks === 0 ? 'not_started' :
    completedTasks === totalTasks ? 'completed' :
    (inProgressTasks > 0 || completedTasks > 0) ? 'in_progress' : 'not_started');

  const statusConfig: Record<string, { label: string; icon: React.ReactNode; badgeCls: string }> = {
    completed: { label: 'Completed', icon: <CheckCircle2 className="h-3.5 w-3.5" />, badgeCls: 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400 border-0' },
    in_progress: { label: 'In Progress', icon: <Loader2 className="h-3.5 w-3.5 animate-spin" />, badgeCls: 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400 border-0' },
    not_started: { label: 'Not Started', icon: <Clock className="h-3.5 w-3.5" />, badgeCls: 'bg-muted text-muted-foreground border-0' },
    delayed: { label: 'Delayed', icon: <Clock className="h-3.5 w-3.5" />, badgeCls: 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400 border-0' },
    blocked: { label: 'Blocked', icon: <AlertCircle className="h-3.5 w-3.5" />, badgeCls: 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400 border-0' },
  };
  const currentStatusCfg = statusConfig[deliverableStatus] || statusConfig.pending;

  return (
    <div className="rounded-xl border border-border bg-card shadow-sm overflow-hidden" style={{ borderLeftWidth: 4, borderLeftColor: color }}>
      {/* Header */}
      <div className="p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <div className="w-10 h-10 rounded-lg flex items-center justify-center flex-shrink-0"
              style={{ backgroundColor: `${color}20` }}>
              {deliverable.icon_url ? (
                <img src={deliverable.icon_url} alt="" className="w-6 h-6" />
              ) : (
                <Layers className="w-5 h-5" style={{ color }} />
              )}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h4 className="font-semibold text-foreground">{deliverable.name}</h4>
                <Badge className={`text-[10px] gap-1 ${currentStatusCfg.badgeCls}`}>
                  {currentStatusCfg.icon} {currentStatusCfg.label}
                </Badge>
                <div className="flex items-center -space-x-1.5">
                  {assignees.slice(0, 3).map((m: any, i: number) => (
                    <Avatar key={i} className="h-7 w-7 border-2 border-card ring-1 ring-border/50" title={m.nome || m.display_name}>
                      <AvatarImage src={m.foto_perfil} alt={m.nome} />
                      <AvatarFallback className="text-[10px] font-bold bg-primary/10 text-primary">
                        {(m.nome || m.display_name || '?').split(' ').map((n: string) => n[0]).join('').slice(0, 2).toUpperCase()}
                      </AvatarFallback>
                    </Avatar>
                  ))}
                  {assignees.length > 3 && (
                    <span className="h-7 w-7 rounded-full bg-muted border-2 border-card flex items-center justify-center text-[10px] font-semibold text-muted-foreground">
                      +{assignees.length - 3}
                    </span>
                  )}
                  <button
                    onClick={() => onAssignMembers?.("deliverable", deliverable.id, deliverable.name, deliverableAssigneeIds)}
                    className="h-7 w-7 rounded-full bg-muted border-2 border-card flex items-center justify-center hover:bg-primary/10 transition-colors"
                    title="Add member"
                  >
                    <UserPlus className="h-3.5 w-3.5 text-muted-foreground" />
                  </button>
                </div>
              </div>
              <div className="flex items-center gap-2 mt-0.5">
                {deliverable.description && (
                  <p className="text-xs text-muted-foreground line-clamp-1">{deliverable.description}</p>
                )}
                {deliverable.due_date && (
                  <span className="text-[10px] text-muted-foreground flex items-center gap-1 flex-shrink-0">
                    <CalendarIcon className="h-3 w-3" /> Due: {format(new Date(deliverable.due_date), 'MMM dd, yyyy')}
                  </span>
                )}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-3 flex-shrink-0">
            <div className="text-right text-sm">
              <span className="font-semibold">{progress}%</span>
              <span className="text-muted-foreground ml-1 text-xs">complete</span>
            </div>
            <div className="w-16">
              <Progress value={progress} className="h-2" />
            </div>
            <button onClick={() => setExpanded(!expanded)}
              className="p-1 rounded-md hover:bg-muted transition-colors">
              <ChevronDown className={`h-5 w-5 text-muted-foreground transition-transform ${expanded ? 'rotate-180' : ''}`} />
            </button>
            {onDeleteDeliverable && (
              <button
                onClick={(e) => { e.stopPropagation(); onDeleteDeliverable(deliverable.id, deliverable.name); }}
                className="p-1 rounded-md hover:bg-destructive/10 transition-colors"
                title="Delete deliverable"
              >
                <Trash2 className="h-4 w-4 text-muted-foreground hover:text-destructive" />
              </button>
            )}
          </div>
        </div>

        {/* Counters row */}
        <div className="flex items-center gap-4 mt-3 ml-[52px] flex-wrap">
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <ListChecks className="h-3.5 w-3.5" />
            <span><strong className="text-foreground">{completedTasks}</strong>/{totalTasks} tasks</span>
          </div>
          {plusTasks > 0 && (
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Target className="h-3.5 w-3.5" />
              <span><strong className="text-foreground">{plusTasks}</strong> plus</span>
            </div>
          )}
          {stageDocCount > 0 && (
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <FileText className="h-3.5 w-3.5" />
              <span><strong className="text-foreground">{stageDocCount}</strong> documents</span>
            </div>
          )}
          {assignees.length > 0 && (
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <UserPlus className="h-3.5 w-3.5" />
              <span><strong className="text-foreground">{assignees.length}</strong> member{assignees.length !== 1 ? 's' : ''}</span>
            </div>
          )}
        </div>

        {/* Quick actions */}
        <div className="flex items-center gap-2 mt-3 ml-[52px]">
          <Button variant="outline" className="gap-2 text-xs h-8" size="sm"
            onClick={() => onUploadDocument?.(deliverable.id)}>
            <Upload className="h-3.5 w-3.5" /> Upload Document
          </Button>
          <Button variant="outline" className="gap-2 text-xs h-8" size="sm"
            onClick={() => onAddTask?.(deliverable.id, deliverable.name)}>
            <Plus className="h-3.5 w-3.5" /> Add Task
          </Button>
        </div>
      </div>

      {/* Expanded: task list */}
      {expanded && (
        <div className="border-t border-border px-5 py-4 bg-muted/20 space-y-4">
          <h5 className="font-semibold text-sm">Tasks & Documents</h5>

          {tasks.length > 0 ? (
            <div className="space-y-3">
              {tasks.map((task) => (
                <TaskAgentCard key={task.id} task={task} projectId={projectId}
                  agentDocs={agentDocs} teamMembers={teamMembers}
                  onRunTask={onRunTask} onUpdateStatus={onUpdateTaskStatus}
                  isUpdating={updatingTaskId === task.id}
                  onViewDoc={onViewDoc} onEditDoc={onEditDoc} onApproveDoc={onApproveDoc}
                  approvingDocId={approvingDocId} onTaskClick={onTaskClick} onAssignMembers={onAssignMembers} canExecuteTasks={canExecuteTasks}
                  onUploadTaskDocument={onUploadTaskDocument}
                  taskFiles={projectFiles.filter((f: any) => f.task_id === task.id)} />
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">No tasks yet.</p>
          )}

          <Button variant="outline" className="gap-2 mx-auto flex" size="sm"
            onClick={() => onAddTask?.(deliverable.id, deliverable.name)}>
            <Plus className="h-4 w-4" /> Add Task
          </Button>

          {/* Uploaded Files Section */}
          {projectFiles.length > 0 && (
            <div className="mt-4 pt-4 border-t border-border">
              <h5 className="font-semibold text-sm mb-2 flex items-center gap-2">
                <Upload className="h-3.5 w-3.5 text-muted-foreground" />
                Uploaded Files ({projectFiles.length})
              </h5>
              <div className="space-y-1.5">
                {projectFiles.map((file: any) => (
                  <div key={file.id} className="flex items-center justify-between text-xs p-2 rounded bg-background border border-border group">
                    <div className="flex items-center gap-2 min-w-0">
                      <FileText className="h-3.5 w-3.5 text-muted-foreground flex-shrink-0" />
                      <span className="truncate">{file.file_name}</span>
                      <span className="text-muted-foreground flex-shrink-0">
                        {file.file_size ? `${(file.file_size / 1024).toFixed(1)} KB` : ''}
                      </span>
                    </div>
                    <div className="flex items-center gap-1">
                      <span className="text-muted-foreground">{new Date(file.created_at).toLocaleDateString()}</span>
                      {file.file_url && (
                        <a href={file.file_url} target="_blank" rel="noopener noreferrer"
                          className="h-6 w-6 p-0 inline-flex items-center justify-center rounded hover:bg-muted transition-colors"
                          title="Download file">
                          <Download className="h-3 w-3 text-muted-foreground" />
                        </a>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
