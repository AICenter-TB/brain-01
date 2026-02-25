import React, { useState, useEffect, useCallback } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useProjectDetails, ProjectDeliverable, ProjectTask } from "@/hooks/useProjectDetails";
import { useProjectOwnership } from "@/hooks/useProjectOwnership";
import { GeneratedDocuments } from "@/components/GeneratedDocuments";
import { DocumentUpload } from "@/components/DocumentUpload";
import { SelectPMPOModal } from "@/components/pm-dashboard/SelectPMPOModal";
import { PageBreadcrumb } from "@/components/PageBreadcrumb";
import { ProjectChat } from "@/components/pm-dashboard/ProjectChat";
import { AgentProjectChat } from "@/components/AgentProjectChat";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { secureClient, entityApi } from "@/lib/secureClient";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Calendar, Users, Target, Brain, Kanban as KanbanIcon,
  Presentation, Upload, AlertCircle, ChevronDown, Plus,
  FileText, Layers, Clock, Play, Eye, CheckCircle2, Loader2,
  RotateCcw
} from "lucide-react";
import { AgentResultsDialog } from "@/components/AgentResultsDialog";
import { DocumentEditModal } from "@/components/DocumentEditModal";

// ─── Color palette ───
const COLORS = [
  '#EF4444', '#F97316', '#EAB308', '#22C55E', '#14B8A6',
  '#3B82F6', '#6366F1', '#A855F7', '#EC4899', '#F43F5E',
  '#0EA5E9', '#84CC16', '#D946EF', '#FB923C', '#2DD4BF'
];
function getColor(i: number, c?: string | null) { return c || COLORS[i % COLORS.length]; }

// ─── Circular Progress ───
function CircularProgress({ value, size = 80, color = 'hsl(var(--primary))', label }: {
  value: number; size?: number; color?: string; label?: string;
}) {
  const r = (size - 8) / 2;
  const circ = 2 * Math.PI * r;
  const offset = circ - (value / 100) * circ;
  return (
    <div className="flex flex-col items-center gap-1">
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="hsl(var(--muted))" strokeWidth={6} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={6}
          strokeDasharray={circ} strokeDashoffset={offset} strokeLinecap="round" className="transition-all duration-500" />
      </svg>
      <span className="text-lg font-bold -mt-[calc(50%+10px)] mb-6">{value}%</span>
      {label && <p className="text-[10px] text-muted-foreground text-center max-w-[90px] leading-tight">{label}</p>}
    </div>
  );
}

// ─── DeliverableCard ───
function DeliverableCard({
  deliverable, index, teamMembers, projectId, agentDocs, onRunTask, onUpdateTaskStatus, updatingTaskId, onViewDoc, onApproveDoc, approvingDocId
}: {
  deliverable: ProjectDeliverable; index: number; teamMembers: any[];
  projectId: string; agentDocs: any[];
  onRunTask: (task: ProjectTask) => void;
  onUpdateTaskStatus: (taskId: string, status: string) => void;
  updatingTaskId: string | null;
  onViewDoc: (doc: any) => void;
  onApproveDoc: (doc: any) => void;
  approvingDocId: string | null;
}) {
  const [expanded, setExpanded] = useState(false);
  const color = getColor(index, deliverable.color);
  const tasks = deliverable.project_tasks || [];
  const totalTasks = tasks.length;
  const completedTasks = tasks.filter(t => t.status === 'completed').length;
  const inProgressTasks = tasks.filter(t => t.status === 'in_progress').length;
  const validatingTasks = tasks.filter(t => t.status === 'validating').length;
  const progress = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;
  
  const assigneeIds = [...new Set(tasks.map(t => t.assignee_id).filter(Boolean))];
  const assignees = assigneeIds.map(id => teamMembers.find(m => m.id === id || m.email === id)).filter(Boolean);

  const deliverableStatus = totalTasks === 0 ? 'empty' :
    completedTasks === totalTasks ? 'completed' :
    (inProgressTasks > 0 || validatingTasks > 0 || completedTasks > 0) ? 'in_progress' : 'pending';

  const statusIcon = deliverableStatus === 'completed' ? <CheckCircle2 className="h-4 w-4 text-green-500" /> :
    deliverableStatus === 'in_progress' ? <Loader2 className="h-4 w-4 text-blue-500 animate-spin" /> : null;

  return (
    <div className="rounded-xl border border-border bg-card shadow-sm overflow-hidden" style={{ borderLeftWidth: 4, borderLeftColor: color }}>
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
                <Badge variant="secondary" className="text-xs">{totalTasks} tasks</Badge>
                {statusIcon}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-3 flex-shrink-0">
            <div className="text-right text-sm">
              <span className="font-semibold">{progress}%</span>
              <span className="text-muted-foreground ml-1 text-xs">complete</span>
              <p className="text-[11px] text-muted-foreground">{completedTasks}/{totalTasks} tasks completed</p>
            </div>
            <div className="w-16">
              <Progress value={progress} className="h-2" />
            </div>
            <button onClick={() => setExpanded(!expanded)}
              className="p-1 rounded-md hover:bg-muted transition-colors">
              <ChevronDown className={`h-5 w-5 text-muted-foreground transition-transform ${expanded ? 'rotate-180' : ''}`} />
            </button>
          </div>
        </div>

        {deliverable.description && (
          <p className="text-sm text-muted-foreground mt-2 ml-[52px]">{deliverable.description}</p>
        )}

        {assignees.length > 0 && (
          <div className="flex items-center gap-1 mt-3 ml-[52px]">
            {assignees.slice(0, 5).map((m: any, i: number) => (
              <Avatar key={i} className="h-7 w-7 border-2 border-background -ml-1 first:ml-0">
                <AvatarImage src={m.foto_perfil} alt={m.nome} />
                <AvatarFallback className="text-[10px] bg-primary/10 text-primary">
                  {m.nome?.split(' ').map((n: string) => n[0]).join('').slice(0, 2).toUpperCase()}
                </AvatarFallback>
              </Avatar>
            ))}
          </div>
        )}

        <div className="mt-3 ml-[52px]">
          <Button variant="outline" className="w-full gap-2 text-sm" size="sm">
            <Upload className="h-4 w-4" /> Upload Document
          </Button>
        </div>
      </div>

      {expanded && (
        <div className="border-t border-border px-5 py-4 bg-muted/20 space-y-4">
          <h5 className="font-semibold text-sm">Documents</h5>

          {tasks.length > 0 ? (
            <div className="space-y-3">
              {tasks.map((task) => (
                <TaskAgentCard key={task.id} task={task} projectId={projectId}
                  agentDocs={agentDocs} teamMembers={teamMembers}
                  onRunTask={onRunTask} onUpdateStatus={onUpdateTaskStatus}
                  isUpdating={updatingTaskId === task.id}
                  onViewDoc={onViewDoc} onApproveDoc={onApproveDoc}
                  approvingDocId={approvingDocId} />
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">No tasks yet.</p>
          )}

          <Button variant="outline" className="gap-2 mx-auto flex" size="sm">
            <Plus className="h-4 w-4" /> Add Tasks
          </Button>
        </div>
      )}
    </div>
  );
}

// ─── Task/Agent Card inside Deliverable ───
function TaskAgentCard({ task, projectId, agentDocs, teamMembers, onRunTask, onUpdateStatus, isUpdating, onViewDoc, onApproveDoc, approvingDocId }: {
  task: ProjectTask; projectId: string; agentDocs: any[]; teamMembers: any[];
  onRunTask: (task: ProjectTask) => void;
  onUpdateStatus: (taskId: string, status: string) => void;
  isUpdating: boolean;
  onViewDoc: (doc: any) => void;
  onApproveDoc: (doc: any) => void;
  approvingDocId: string | null;
}) {
  const [expanded, setExpanded] = useState(false);
  const relatedDocs = agentDocs.filter(d => d.agent_name === task.name || d.title?.includes(task.name));
  const hasDocuments = relatedDocs.length > 0;
  
  const statusConfig: Record<string, { bg: string; text: string; icon: React.ReactNode }> = {
    completed: { bg: 'bg-green-100 dark:bg-green-900/30', text: 'text-green-700 dark:text-green-400', icon: <CheckCircle2 className="h-3 w-3" /> },
    in_progress: { bg: 'bg-blue-100 dark:bg-blue-900/30', text: 'text-blue-700 dark:text-blue-400', icon: <Loader2 className="h-3 w-3 animate-spin" /> },
    pending: { bg: 'bg-muted', text: 'text-muted-foreground', icon: <Clock className="h-3 w-3" /> },
    validating: { bg: 'bg-amber-100 dark:bg-amber-900/30', text: 'text-amber-700 dark:text-amber-400', icon: <Eye className="h-3 w-3" /> },
  };
  const currentStatus = statusConfig[task.status] || statusConfig.pending;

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
              <span className="font-medium text-sm">{task.name}</span>
              {task.is_plus && <Badge variant="outline" className="text-[10px] px-1.5 py-0 border-primary/30 text-primary">Plus</Badge>}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2 flex-shrink-0">
          <Badge className={`text-[10px] ${currentStatus.bg} ${currentStatus.text} border-0 gap-1`}>
            {currentStatus.icon}
            {task.status || 'pending'}
          </Badge>

          {/* Action buttons based on status */}
          {task.status === 'pending' && (
            <Button size="sm" variant="default" className="h-7 text-xs gap-1.5"
              onClick={() => onRunTask(task)} disabled={isUpdating}>
              {isUpdating ? <Loader2 className="h-3 w-3 animate-spin" /> : <Play className="h-3 w-3" />}
              Run Task
            </Button>
          )}
          {task.status === 'in_progress' && (
            <Button size="sm" variant="outline" className="h-7 text-xs gap-1.5 border-amber-300 text-amber-700 hover:bg-amber-50 dark:border-amber-600 dark:text-amber-400 dark:hover:bg-amber-950/30"
              onClick={() => onUpdateStatus(task.id, 'validating')} disabled={isUpdating}>
              {isUpdating ? <Loader2 className="h-3 w-3 animate-spin" /> : <Eye className="h-3 w-3" />}
              Validate
            </Button>
          )}
          {task.status === 'validating' && (
            <div className="flex items-center gap-1">
              <Button size="sm" variant="outline" className="h-7 text-xs gap-1 border-green-300 text-green-700 hover:bg-green-50 dark:border-green-600 dark:text-green-400 dark:hover:bg-green-950/30"
                onClick={() => onUpdateStatus(task.id, 'completed')} disabled={isUpdating}>
                {isUpdating ? <Loader2 className="h-3 w-3 animate-spin" /> : <CheckCircle2 className="h-3 w-3" />}
                Approve
              </Button>
              <Button size="sm" variant="ghost" className="h-7 text-xs gap-1 text-muted-foreground"
                onClick={() => onUpdateStatus(task.id, 'in_progress')} disabled={isUpdating}>
                <RotateCcw className="h-3 w-3" /> Redo
              </Button>
            </div>
          )}
          {hasDocuments && (
            <Button size="sm" variant="ghost" className="h-7 text-xs gap-1 text-muted-foreground"
              onClick={() => setExpanded(!expanded)}>
              <FileText className="h-3 w-3" /> {relatedDocs.length} doc{relatedDocs.length > 1 ? 's' : ''}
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
                <Button size="sm" variant="ghost" className="h-6 w-6 p-0" onClick={() => onViewDoc(doc)}>
                  <Eye className="h-3 w-3" />
                </Button>
              </div>
            </div>
          )) : (
            <p className="text-xs text-muted-foreground text-center py-2">No documents generated yet. Run the task to generate.</p>
          )}
        </div>
      )}
    </div>
  );
}

// ─── Main Page ───
export default function ProjectDetails() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { project, isLoading, error, refetch } = useProjectDetails(id!);
  const { isReadOnly } = useProjectOwnership(id);
  const [showPMPOModal, setShowPMPOModal] = useState(false);
  const [updatingTaskId, setUpdatingTaskId] = useState<string | null>(null);
  const [activeAgentChat, setActiveAgentChat] = useState<{ agent: any; task: ProjectTask } | null>(null);
  const [editingDoc, setEditingDoc] = useState<any>(null);
  const [approvingDocId, setApprovingDocId] = useState<string | null>(null);

  // Fetch agent documents for this project
  const { data: agentDocs = [], refetch: refetchDocs } = useQuery({
    queryKey: ['project-agent-docs', id],
    queryFn: async () => {
      const { data } = await secureClient
        .from('agent_documents')
        .select('id, title, content, status, document_type, created_at, agent_id, agents(name, icon, color, icone_url)')
        .eq('project_id', id!)
        .order('created_at', { ascending: false })
        .execute();
      return (data || []).map((d: any) => ({ ...d, agent_name: d.agents?.name }));
    },
    enabled: !!id,
  });

  // ─── Update task status ───
  const handleUpdateTaskStatus = useCallback(async (taskId: string, newStatus: string) => {
    setUpdatingTaskId(taskId);
    try {
      const { error } = await secureClient
        .from('project_tasks')
        .eq('id', taskId)
        .update({ status: newStatus });

      if (error) throw error;

      toast.success(`Task status updated to ${newStatus}`);
      refetch();
      refetchDocs();
    } catch (err) {
      console.error('Error updating task status:', err);
      toast.error('Failed to update task status');
    } finally {
      setUpdatingTaskId(null);
    }
  }, [refetch, refetchDocs]);

  // ─── Run task: find agent and open chat ───
  const handleRunTask = useCallback(async (task: ProjectTask) => {
    if (!task.template_agent_id) {
      toast.error('This task has no agent assigned. Cannot run.');
      return;
    }

    setUpdatingTaskId(task.id);
    try {
      // Fetch agent data
      const { data: agentData, error: agentError } = await secureClient
        .from('agents')
        .select('id, name, description, category, icon, color, icone_url')
        .eq('id', task.template_agent_id)
        .maybeSingle()
        .execute();

      if (agentError || !agentData) {
        toast.error('Agent not found for this task');
        return;
      }

      // Update task status to in_progress
      await secureClient
        .from('project_tasks')
        .eq('id', task.id)
        .update({ status: 'in_progress' });

      // Open agent chat
      setActiveAgentChat({ agent: agentData, task });
      refetch();
    } catch (err) {
      console.error('Error running task:', err);
      toast.error('Failed to start task');
    } finally {
      setUpdatingTaskId(null);
    }
  }, [refetch]);

  // ─── Approve document directly (with SharePoint upload) ───
  const handleApproveDoc = useCallback(async (doc: any) => {
    setApprovingDocId(doc.id);
    try {
      const result = await entityApi.call('stage-requests-api', 'aprovar_documento_direto', {
        document_id: doc.id,
        project_id: project?.id || '',
      });

      if (result?.error) throw new Error(typeof result.error === 'string' ? result.error : result.error?.message);

      const sharepointMsg = result?.data?.sharepoint_uploaded 
        ? ' (uploaded to SharePoint)' 
        : '';
      toast.success(`Document approved successfully!${sharepointMsg}`);
      refetchDocs();
    } catch (err) {
      console.error('Error approving document:', err);
      toast.error('Failed to approve document');
    } finally {
      setApprovingDocId(null);
    }
  }, [refetchDocs, project?.id]);

  useEffect(() => {
    if (project && !project.pm_po_id) setShowPMPOModal(true);
  }, [project]);

  if (isLoading) {
    return (
      <div className="min-h-full bg-background">
        <main className="container mx-auto px-4 py-8 text-center">
          <p className="text-muted-foreground">Loading project details...</p>
        </main>
      </div>
    );
  }

  if (error || !project) {
    return (
      <div className="min-h-full bg-background">
        <main className="container mx-auto px-4 py-8 text-center">
          <p className="text-muted-foreground">Project not found or error loading.</p>
          <Button onClick={() => navigate('/projects')} className="mt-4">Back to Projects</Button>
        </main>
      </div>
    );
  }

  // ─── Computed ───
  const allMethodologies = project.methodologies || [];
  const deliverables = project.deliverables || [];
  const allTasks = deliverables.flatMap(d => d.project_tasks || []);
  const allPlusTasks = allTasks.filter(t => t.is_plus);
  const completedTasks = allTasks.filter(t => t.status === 'completed');
  const completedPlusTasks = allPlusTasks.filter(t => t.status === 'completed');
  const completedDeliverables = deliverables.filter(d => {
    const t = d.project_tasks || [];
    return t.length > 0 && t.every(x => x.status === 'completed');
  });
  const overallProgress = allTasks.length > 0 ? Math.round((completedTasks.length / allTasks.length) * 100) : 0;

  const allEndDates = [
    ...allTasks.map(t => t.end_date).filter(Boolean),
    ...project.stages.map(s => s.fim_previsto).filter(Boolean)
  ].map(d => new Date(d!));
  const deliveryDate = allEndDates.length > 0 ? new Date(Math.max(...allEndDates.map(d => d.getTime()))) : null;

  const stageNames = project.stages.map(s => s.nome);

  // Cronograma months - use project_tasks dates from deliverables (sem fallback)
  const allTasksWithDates = project.deliverables
    .flatMap(d => (d.project_tasks || []).map(t => ({ ...t, deliverableName: d.name, deliverableColor: d.color })))
    .filter(t => t.start_date && t.end_date);
  
  const allCronoDates = allTasksWithDates.flatMap(t => [new Date(t.start_date!), new Date(t.end_date!)]);
  
  const cronoStart = allCronoDates.length > 0 ? new Date(Math.min(...allCronoDates.map(d => d.getTime()))) : new Date();
  const cronoEnd = allCronoDates.length > 0 ? new Date(Math.max(...allCronoDates.map(d => d.getTime()))) : new Date();
  
  const months: { label: string; start: Date; end: Date }[] = [];
  if (allCronoDates.length > 0) {
    const cur = new Date(cronoStart.getFullYear(), cronoStart.getMonth(), 1);
    const endMonth = new Date(cronoEnd.getFullYear(), cronoEnd.getMonth() + 1, 0);
    while (cur <= endMonth) {
      const mStart = new Date(cur);
      const mEnd = new Date(cur.getFullYear(), cur.getMonth() + 1, 0);
      months.push({
        label: cur.toLocaleDateString('en-US', { month: 'short' }),
        start: mStart, end: mEnd
      });
      cur.setMonth(cur.getMonth() + 1);
    }
  }
  const totalCronoRange = cronoEnd.getTime() - cronoStart.getTime() || 1;
  const hasCronoData = allTasksWithDates.length > 0;

  return (
    <div className="min-h-full bg-muted/30 w-full">
      <SelectPMPOModal open={showPMPOModal} onClose={() => { setShowPMPOModal(false); refetch(); }}
        projectId={id!} currentPMPO={project?.pm_po_id} />

      {/* Agent Chat Dialog */}
      {activeAgentChat && (
        <AgentProjectChat
          agent={activeAgentChat.agent}
          projectId={id!}
          isOpen={!!activeAgentChat}
          onClose={() => {
            setActiveAgentChat(null);
            refetch();
            refetchDocs();
          }}
          onNewResult={() => {
            refetch();
            refetchDocs();
          }}
        />
      )}

      <main className="w-full max-w-7xl mx-auto px-4 py-6 space-y-4">
        <PageBreadcrumb items={[{ label: "Projects", href: "/projects" }, { label: project.nome }]} />

        {/* ─── HEADER + ACTION BUTTONS INLINE ─── */}
        <div className="space-y-1">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-3">
              <h1 className="text-2xl font-bold text-foreground">{project.nome}</h1>
              <Badge className="bg-green-100 text-green-700 border-green-200 text-[10px]">{project.status}</Badge>
              {overallProgress > 0 && (
                <div className="flex items-center gap-2">
                  <Progress value={overallProgress} className="h-2 w-24" />
                  <span className="text-xs font-medium text-muted-foreground">{overallProgress}%</span>
                </div>
              )}
            </div>
            <div className="flex items-center gap-1.5">
              <Button onClick={() => window.open(`/projects/${id}/preview`, '_blank')} variant="outline" size="sm" className="gap-1.5 h-8 text-xs">
                <Eye className="h-3.5 w-3.5" /> Preview
              </Button>
              <Button onClick={() => navigate(`/projects/${id}/kanban`)} variant="outline" size="sm" className="gap-1.5 h-8 text-xs relative">
                <KanbanIcon className="h-3.5 w-3.5" /> Kanban
                <Badge className="absolute -top-2 -right-2 text-[8px] px-1 py-0 leading-tight bg-primary text-primary-foreground animate-pulse">Beta</Badge>
              </Button>
              <Button onClick={() => navigate(`/projects/${id}/slides`)} variant="outline" size="sm" className="gap-1.5 h-8 text-xs relative">
                <Presentation className="h-3.5 w-3.5" /> Slides
                <Badge className="absolute -top-2 -right-2 text-[8px] px-1 py-0 leading-tight bg-primary text-primary-foreground animate-pulse">Beta</Badge>
              </Button>
              <Button onClick={() => navigate(`/projects/${id}/mindmap`)} variant="outline" size="sm" className="gap-1.5 h-8 text-xs relative">
                <Brain className="h-3.5 w-3.5" /> Mind Map
                <Badge className="absolute -top-2 -right-2 text-[8px] px-1 py-0 leading-tight bg-primary text-primary-foreground animate-pulse">Beta</Badge>
              </Button>
            </div>
          </div>
          {project.cliente && <p className="text-sm text-muted-foreground">{project.cliente}</p>}
          <div className="flex items-center gap-2">
            {project.tipo_projeto && <Badge variant="secondary" className="text-[10px]">{project.tipo_projeto}</Badge>}
          </div>
          {project.descricao && <p className="text-xs text-muted-foreground max-w-3xl leading-relaxed">{project.descricao}</p>}
        </div>

        {/* ─── METHODOLOGY & PROGRESS ─── */}
        {allMethodologies.length > 0 ? (
          <div className="space-y-4">
            {allMethodologies.map((pm) => {
              const meth = pm.methodologies;
              if (!meth) return null;
              const methDeliverables = deliverables.filter(d => d.methodology_id === meth.id);
              const methTasks = methDeliverables.flatMap(d => d.project_tasks || []);
              const methCompletedTasks = methTasks.filter(t => t.status === 'completed');
              const methPlusTasks = methTasks.filter(t => t.is_plus);
              const methCompletedPlus = methPlusTasks.filter(t => t.status === 'completed');
              const methCompletedDeliverables = methDeliverables.filter(d => {
                const t = d.project_tasks || [];
                return t.length > 0 && t.every(x => x.status === 'completed');
              });
              const methProgress = methTasks.length > 0 ? Math.round((methCompletedTasks.length / methTasks.length) * 100) : 0;

              return (
                <div key={pm.id} className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                  <div className="rounded-xl border-2 border-primary/30 bg-card p-4">
                    <p className="text-[10px] text-muted-foreground uppercase tracking-wider mb-1.5">Methodology</p>
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-2">
                        {meth.icon_url ? <img src={meth.icon_url} alt="" className="w-5 h-5" /> :
                          <Layers className="w-4 h-4 text-primary" />}
                        <span className="text-sm font-bold text-primary">{meth.name}</span>
                      </div>
                      {meth.description && <p className="text-xs text-muted-foreground">{meth.description}</p>}
                      {stageNames.length > 0 && (
                        <p className="text-[10px] text-muted-foreground">{stageNames.join(' → ')}</p>
                      )}
                    </div>
                  </div>

                  <div className="rounded-xl border border-border bg-card p-4">
                    <div className="flex items-center justify-between mb-2">
                      <p className="text-[10px] text-muted-foreground uppercase tracking-wider">Delivery Project:</p>
                      <div className="flex items-center gap-2">
                        <Progress value={methProgress} className="h-2 w-20" />
                        <span className="text-xs font-bold">{methProgress}%</span>
                      </div>
                    </div>
                    <div className="grid grid-cols-3 gap-3">
                      <div className="text-center">
                        <p className="text-sm font-bold">{methCompletedTasks.length}/{methTasks.length}</p>
                        <p className="text-[10px] text-muted-foreground">Tasks Completed</p>
                      </div>
                      <div className="text-center">
                        <p className="text-sm font-bold">{methCompletedPlus.length}/{methPlusTasks.length}</p>
                        <p className="text-[10px] text-muted-foreground">Tasks Plus</p>
                      </div>
                      <div className="text-center">
                        <p className="text-sm font-bold">{methCompletedDeliverables.length}/{methDeliverables.length}</p>
                        <p className="text-[10px] text-muted-foreground">Deliverables</p>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="rounded-xl border-2 border-dashed border-border bg-card p-5 text-center">
            <p className="text-sm text-muted-foreground">No methodology assigned</p>
            <Button variant="outline" className="gap-2 mt-2" size="sm">
              <Plus className="h-4 w-4" /> Add Methodology
            </Button>
          </div>
        )}

        {/* ─── MAIN GRID ─── */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

          {/* ─── LEFT ─── */}
          <div className="lg:col-span-2 space-y-4">

            {/* PROJECT OVERVIEW */}
            <Accordion type="multiple" defaultValue={["overview"]}>
              <AccordionItem value="overview" className="border rounded-xl bg-card">
                <AccordionTrigger className="px-5 py-4 hover:no-underline">
                  <div className="text-left">
                    <h3 className="font-semibold text-lg">Project Overview</h3>
                    <p className="text-sm text-muted-foreground font-normal">Follow the project's progress.</p>
                  </div>
                </AccordionTrigger>
                <AccordionContent className="px-5 pb-5">
                  {deliverables.length > 0 ? (
                    <div className="space-y-6">
                      <div className="flex items-start gap-6 flex-wrap">
                        {deliverables.map((d, i) => {
                          const t = d.project_tasks || [];
                          const comp = t.filter(x => x.status === 'completed').length;
                          const pct = t.length > 0 ? Math.round((comp / t.length) * 100) : 0;
                          return (
                            <CircularProgress key={d.id} value={pct}
                              color={getColor(i, d.color)} label={`${d.name} ${pct}% Completed`} />
                          );
                        })}

                        <div className="flex-1 min-w-[180px] space-y-1 text-sm pt-2">
                          <p><span className="font-bold text-lg">{completedTasks.length}/{allTasks.length}</span> <span className="text-muted-foreground">Tasks Completed</span></p>
                          <p><span className="font-bold text-lg">{completedPlusTasks.length}/{allPlusTasks.length}</span> <span className="text-muted-foreground">Tasks Plus Completed</span></p>
                          <p><span className="font-bold text-lg">{completedDeliverables.length}/{deliverables.length}</span> <span className="text-muted-foreground">Deliverables Completed</span></p>
                        </div>
                      </div>

                      {/* Delivery dates per deliverable */}
                      <div className="space-y-4">
                        <h4 className="font-semibold text-sm text-muted-foreground">Delivery date</h4>
                        {deliverables.map((d, i) => {
                          const t = d.project_tasks || [];
                          const endDates = t.map(x => x.end_date).filter(Boolean).map(x => new Date(x!));
                          const maxEnd = endDates.length > 0 ? new Date(Math.max(...endDates.map(x => x.getTime()))) : null;
                          const completedCount = t.filter(x => x.status === 'completed').length;
                          const pct = t.length > 0 ? Math.round((completedCount / t.length) * 100) : 0;

                          return (
                            <Accordion key={d.id} type="single" collapsible>
                              <AccordionItem value={d.id} className="border-0">
                                <AccordionTrigger className="py-2 px-3 rounded-lg hover:no-underline hover:bg-muted/50"
                                  style={{ borderLeft: `3px solid ${getColor(i, d.color)}` }}>
                                  <div className="flex items-center gap-4 flex-1">
                                    <span className="font-medium text-sm">{d.name}</span>
                                    <span className="text-xs text-muted-foreground">
                                      {maxEnd ? maxEnd.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }) : 'No date'}
                                    </span>
                                    <div className="flex items-center gap-2 ml-auto">
                                      <Progress value={pct} className="h-1.5 w-16" />
                                      <Badge variant="outline" className="text-[10px]">{pct}%</Badge>
                                    </div>
                                  </div>
                                </AccordionTrigger>
                                <AccordionContent className="pt-2 px-3">
                                  {t.length > 0 ? (
                                    <Table>
                                      <TableHeader>
                                        <TableRow>
                                          <TableHead className="text-xs">Task</TableHead>
                                          <TableHead className="text-xs">Start Date</TableHead>
                                          <TableHead className="text-xs">End Date</TableHead>
                                          <TableHead className="text-xs">Status</TableHead>
                                        </TableRow>
                                      </TableHeader>
                                      <TableBody>
                                        {t.map(task => {
                                          const taskStatusColor = task.status === 'completed' ? 'bg-green-50 text-green-700 dark:bg-green-900/30 dark:text-green-400' :
                                            task.status === 'in_progress' ? 'bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400' :
                                            task.status === 'validating' ? 'bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400' : '';
                                          return (
                                            <TableRow key={task.id}>
                                              <TableCell className="text-xs font-medium">{task.name}</TableCell>
                                              <TableCell className="text-xs">{task.start_date ? new Date(task.start_date).toLocaleDateString() : '-'}</TableCell>
                                              <TableCell className="text-xs">{task.end_date ? new Date(task.end_date).toLocaleDateString() : '-'}</TableCell>
                                              <TableCell>
                                                <Badge variant="outline" className={`text-[10px] ${taskStatusColor}`}>
                                                  {task.status || 'pending'}
                                                </Badge>
                                              </TableCell>
                                            </TableRow>
                                          );
                                        })}
                                      </TableBody>
                                    </Table>
                                  ) : (
                                    <p className="text-xs text-muted-foreground">No tasks</p>
                                  )}
                                </AccordionContent>
                              </AccordionItem>
                            </Accordion>
                          );
                        })}

                        {deliveryDate && (
                          <p className="text-xs text-muted-foreground mt-2">
                            Project completion date: {deliveryDate.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}
                          </p>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="text-center py-6 text-muted-foreground">
                      <p className="text-sm">No deliverables yet. Add deliverables to track progress.</p>
                    </div>
                  )}
                </AccordionContent>
              </AccordionItem>

              {/* CRONOGRAMA */}
              <AccordionItem value="cronograma" className="border rounded-xl bg-card mt-4">
                <AccordionTrigger className="px-5 py-4 hover:no-underline">
                  <div className="text-left">
                    <h3 className="font-semibold text-lg">Cronograma Project Framework</h3>
                    <p className="text-sm text-muted-foreground font-normal">Graphic representation of project stages</p>
                  </div>
                </AccordionTrigger>
                <AccordionContent className="px-5 pb-5">
                  {hasCronoData ? (
                    <div className="space-y-3">
                      <h4 className="text-sm font-semibold text-center">Strategy Cronograma</h4>
                      
                      {months.length > 0 && (
                        <div className="flex ml-32">
                          {months.map((m, i) => {
                            const w = ((m.end.getTime() - m.start.getTime()) / totalCronoRange) * 100;
                            return (
                              <div key={i} className="text-center text-[10px] text-muted-foreground border-l border-border/60"
                                style={{ width: `${Math.max(w, 2)}%` }}>
                                {m.label}
                              </div>
                            );
                          })}
                        </div>
                      )}

                      <div className="space-y-2">
                        {allTasksWithDates.length > 0 ? (
                          // New model: render tasks with deliverable colors
                          allTasksWithDates.map((task, idx) => {
                            const sStart = new Date(task.start_date!);
                            const sEnd = new Date(task.end_date!);
                            const left = ((sStart.getTime() - cronoStart.getTime()) / totalCronoRange) * 100;
                            const width = Math.max(((sEnd.getTime() - sStart.getTime()) / totalCronoRange) * 100, 3);
                            return (
                              <div key={task.id} className="flex items-center gap-3">
                                <span className="text-[11px] w-32 truncate text-muted-foreground flex-shrink-0">{task.name}</span>
                                <div className="flex-1 h-7 bg-muted/40 rounded relative border border-border/30">
                                  {months.map((m, mi) => {
                                    const mLeft = ((m.start.getTime() - cronoStart.getTime()) / totalCronoRange) * 100;
                                    return <div key={mi} className="absolute top-0 bottom-0 border-l border-border/40" style={{ left: `${mLeft}%` }} />;
                                  })}
                                  <div className="absolute h-full rounded flex items-center justify-center overflow-hidden" style={{
                                    left: `${left}%`, width: `${width}%`,
                                    backgroundColor: task.deliverableColor || COLORS[idx % COLORS.length]
                                  }}>
                                    <span className="text-[8px] text-white font-medium whitespace-nowrap drop-shadow-sm px-1">
                                      {sStart.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })} - {sEnd.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}
                                    </span>
                                  </div>
                                </div>
                              </div>
                            );
                          })
                        ) : (
                          // Fallback: old stages model
                          project.stages.map((stage, idx) => {
                            const sStart = new Date(stage.inicio);
                            const sEnd = new Date(stage.fim_previsto);
                            const left = ((sStart.getTime() - cronoStart.getTime()) / totalCronoRange) * 100;
                            const width = Math.max(((sEnd.getTime() - sStart.getTime()) / totalCronoRange) * 100, 3);
                            return (
                              <div key={stage.id} className="flex items-center gap-3">
                                <span className="text-[11px] w-32 truncate text-muted-foreground flex-shrink-0">{stage.nome}</span>
                                <div className="flex-1 h-7 bg-muted/40 rounded relative border border-border/30">
                                  {months.map((m, mi) => {
                                    const mLeft = ((m.start.getTime() - cronoStart.getTime()) / totalCronoRange) * 100;
                                    return <div key={mi} className="absolute top-0 bottom-0 border-l border-border/40" style={{ left: `${mLeft}%` }} />;
                                  })}
                                  <div className="absolute h-full rounded" style={{
                                    left: `${left}%`, width: `${width}%`,
                                    backgroundColor: COLORS[idx % COLORS.length]
                                  }} />
                                </div>
                              </div>
                            );
                          })
                        )}
                      </div>

                      <div className="flex items-center gap-4 mt-3 flex-wrap">
                        {allTasksWithDates.length > 0 ? (
                          <>
                            <span className="text-[10px] text-muted-foreground font-medium">Deliverables:</span>
                            {project.deliverables.filter(d => (d.project_tasks || []).some(t => t.start_date && t.end_date)).map((d, i) => (
                              <div key={d.id} className="flex items-center gap-1.5">
                                <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: d.color || COLORS[i % COLORS.length] }} />
                                <span className="text-[10px] text-muted-foreground">{d.name}</span>
                              </div>
                            ))}
                          </>
                        ) : (
                          <>
                            <span className="text-[10px] text-muted-foreground font-medium">Stages project:</span>
                            {project.stages.map((s, i) => (
                              <div key={s.id} className="flex items-center gap-1.5">
                                <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: COLORS[i % COLORS.length] }} />
                                <span className="text-[10px] text-muted-foreground">{s.nome}</span>
                              </div>
                            ))}
                          </>
                        )}
                      </div>
                    </div>
                  ) : (
                    <p className="text-sm text-muted-foreground text-center py-4">No tasks with dates defined yet.</p>
                  )}
                </AccordionContent>
              </AccordionItem>
            </Accordion>

            {/* ─── RUN YOUR PROJECT NOW ─── */}
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-xl font-bold">Run your project now</h3>
                  <div className="flex items-center gap-2 mt-2">
                    <p className="text-sm text-muted-foreground font-medium">Allocated team</p>
                    <div className="flex -space-x-2 ml-2">
                      {project.team_members.slice(0, 6).map((m) => (
                        <Avatar key={m.id} className="h-8 w-8 border-2 border-background">
                          <AvatarImage src={m.foto_perfil || undefined} alt={m.nome} />
                          <AvatarFallback className="text-[10px] bg-primary/10 text-primary">
                            {m.nome?.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase()}
                          </AvatarFallback>
                        </Avatar>
                      ))}
                      {project.team_members.length > 6 && (
                        <Avatar className="h-8 w-8 border-2 border-background">
                          <AvatarFallback className="text-[10px] bg-muted text-muted-foreground">+{project.team_members.length - 6}</AvatarFallback>
                        </Avatar>
                      )}
                    </div>
                  </div>
                </div>
                <Button variant="outline" className="gap-2" size="sm">
                  <Plus className="h-4 w-4" /> Add Deliverable
                </Button>
              </div>

              {/* DELIVERABLE CARDS */}
              {deliverables.length > 0 ? (
                <div className="space-y-4">
                  {deliverables.map((d, i) => (
                    <DeliverableCard key={d.id} deliverable={d} index={i}
                      teamMembers={project.team_members} projectId={id!}
                      agentDocs={agentDocs}
                      onRunTask={handleRunTask}
                      onUpdateTaskStatus={handleUpdateTaskStatus}
                      updatingTaskId={updatingTaskId}
                      onViewDoc={(doc) => setEditingDoc(doc)}
                      onApproveDoc={handleApproveDoc}
                      approvingDocId={approvingDocId} />
                  ))}
                </div>
              ) : (
                <div className="text-center py-8 text-muted-foreground border border-dashed rounded-xl">
                  <Layers className="h-8 w-8 mx-auto mb-2 opacity-50" />
                  <p>No deliverables added yet.</p>
                  <p className="text-sm">Add a deliverable to start running your project.</p>
                </div>
              )}
            </div>

            {/* Upload Files */}
            <div className="rounded-xl border border-border bg-card p-5 space-y-3">
              <h3 className="font-semibold text-lg">Upload Files</h3>
              <p className="text-sm text-muted-foreground">List of bakers involved in similar projects</p>
              <DocumentUpload projectId={id!} />
            </div>
          </div>

          {/* ─── RIGHT SIDEBAR ─── */}
          <div className="lg:col-span-1 space-y-4">

            {/* Chat */}
            <div className="rounded-xl border border-border bg-card overflow-hidden flex flex-col" style={{ height: '520px' }}>
              <div className="px-4 py-2.5 border-b border-border flex items-center gap-2">
                <Brain className="h-4 w-4 text-primary" />
                <div>
                  <h4 className="font-semibold text-xs">Project Assistant</h4>
                  <p className="text-[10px] text-muted-foreground">Ask questions about this project</p>
                </div>
              </div>
              <div className="flex-1 min-h-0 p-3">
                <ProjectChat projectData={project} />
              </div>
            </div>

            {/* Preview Project */}
            <div className="rounded-xl border border-border bg-card p-4 space-y-3">
              <h4 className="font-semibold">Preview Project</h4>
              <div className="space-y-2 text-sm">
                <div>
                  <p className="text-[11px] text-muted-foreground">Project</p>
                  <p className="font-medium">{project.nome}</p>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <p className="text-[11px] text-muted-foreground">Client</p>
                    <p className="font-medium">{project.cliente || '-'}</p>
                  </div>
                  <div>
                    <p className="text-[11px] text-muted-foreground">Sector / Industry</p>
                    <p className="font-medium">{project.tipo_projeto || '-'}</p>
                  </div>
                </div>
                {allMethodologies.length > 0 && (
                  <div>
                    <p className="text-[11px] text-muted-foreground">Methodologies</p>
                    <div className="space-y-1 mt-0.5">
                      {allMethodologies.map((pm) => (
                        <div key={pm.id} className="flex items-center gap-1.5">
                          <Layers className="h-3.5 w-3.5 text-primary" />
                          <span className="font-medium text-xs text-primary">{pm.methodologies?.name}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
                {deliverables.length > 0 && (
                  <div>
                    <p className="text-[11px] text-muted-foreground">Deliverables</p>
                    <div className="space-y-1 mt-1">
                      {deliverables.map((d, i) => {
                        const t = d.project_tasks || [];
                        const comp = t.filter(x => x.status === 'completed').length;
                        const pct = t.length > 0 ? Math.round((comp / t.length) * 100) : 0;
                        return (
                          <div key={d.id} className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5">
                              <div className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: getColor(i, d.color) }} />
                              <span className="text-xs">{d.name}</span>
                            </div>
                            <span className="text-[10px] text-muted-foreground">{pct}%</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
                {allTasks.length > 0 && (
                  <>
                    <div>
                      <p className="text-[11px] text-muted-foreground">Tasks select</p>
                      <div className="space-y-0.5 mt-1">
                        {allTasks.filter(t => !t.is_plus).slice(0, 5).map(t => (
                          <div key={t.id} className="flex items-center justify-between">
                            <p className="text-xs">• {t.name}</p>
                            <Badge variant="outline" className={`text-[9px] ${
                              t.status === 'completed' ? 'bg-green-50 text-green-700 dark:bg-green-900/30 dark:text-green-400' : ''
                            }`}>{t.status || 'pending'}</Badge>
                          </div>
                        ))}
                      </div>
                    </div>
                    {allPlusTasks.length > 0 && (
                      <div>
                        <p className="text-[11px] text-muted-foreground">Tasks Plus</p>
                        <div className="space-y-0.5 mt-1">
                          {allPlusTasks.slice(0, 5).map(t => (
                            <div key={t.id} className="flex items-center justify-between">
                              <p className="text-xs">• {t.name}</p>
                              <Badge variant="outline" className={`text-[9px] ${
                                t.status === 'completed' ? 'bg-green-50 text-green-700 dark:bg-green-900/30 dark:text-green-400' : ''
                              }`}>{t.status || 'pending'}</Badge>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>

            {/* Upload Files sidebar */}
            <div className="rounded-xl border border-border bg-card p-4 space-y-3">
              <h4 className="font-semibold">Upload Files</h4>
              <p className="text-[11px] text-muted-foreground">List of bakers involved in similar projects</p>
              <GeneratedDocuments projectId={id!} />
            </div>

            {/* Allocated Team */}
            <div className="rounded-xl border border-border bg-card p-4 space-y-3">
              <h4 className="font-semibold">Allocated team</h4>
              <p className="text-[11px] text-muted-foreground">Bakers integrated into the project</p>
              <div className="space-y-2">
                {project.team_members.map((m) => (
                  <div key={m.id} className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Avatar className="h-8 w-8">
                        <AvatarImage src={m.foto_perfil || undefined} alt={m.nome} />
                        <AvatarFallback className="text-[10px] bg-primary/10 text-primary">
                          {m.nome?.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase()}
                        </AvatarFallback>
                      </Avatar>
                      <span className="text-sm font-medium">{m.nome}</span>
                    </div>
                    <Badge variant="secondary" className="text-[10px]">{m.papel || m.cargo}</Badge>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* Document Edit Modal */}
      <DocumentEditModal
        open={!!editingDoc}
        onOpenChange={(open) => { if (!open) setEditingDoc(null); }}
        document={editingDoc ? {
          id: editingDoc.id,
          title: editingDoc.title,
          content: editingDoc.content || '',
          agent_id: editingDoc.agent_id,
        } : null}
        onSave={() => { refetchDocs(); setEditingDoc(null); }}
      />
    </div>
  );
}
