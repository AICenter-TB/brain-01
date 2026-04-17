import React, { useState, useEffect, useCallback } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useProjectDetails, ProjectDeliverable, ProjectTask } from "@/hooks/useProjectDetails";
import { DeliverableListDnD } from "@/components/project-details/DeliverableListDnD";
import { useProjectOwnership } from "@/hooks/useProjectOwnership";
import { GeneratedDocuments } from "@/components/GeneratedDocuments";
import { ChatBrainDocuments } from "@/components/project-details/ChatBrainDocuments";
import { DocumentUpload } from "@/components/DocumentUpload";
import { ProjectFilesManager } from "@/components/project-details/ProjectFilesManager";
import { SelectPMPOModal } from "@/components/pm-dashboard/SelectPMPOModal";
import { PageBreadcrumb } from "@/components/PageBreadcrumb";

import { AgentProjectChat } from "@/components/AgentProjectChat";

import { ScrollArea } from "@/components/ui/scroll-area";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { secureClient, entityApi } from "@/lib/secureClient";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Calendar, Users, Target, Brain, Kanban as KanbanIcon,
  Presentation, Upload, AlertCircle, ChevronDown, Plus,
  FileText, Layers, Clock, Play, Eye, CheckCircle2, Loader2,
  RotateCcw, List, LayoutGrid, Sparkles
} from "lucide-react";
import { ProjectHeader } from "@/components/project-details/ProjectHeader";
import { useSystemPermissions } from "@/hooks/useSystemPermissions";
import { ProgressDashboard } from "@/components/project-details/ProgressDashboard";
import { ProjectGanttChart } from "@/components/project-details/ProjectGanttChart";
import { StageCard } from "@/components/project-details/StageCard";
import { AgentResultsDialog } from "@/components/AgentResultsDialog";
import { DocumentEditModal } from "@/components/DocumentEditModal";
import { TaskDetailModal } from "@/components/project-details/TaskDetailModal";
import { TaskKanbanBoard } from "@/components/project-details/TaskKanbanBoard";
import { BlocksKanbanView } from "@/components/project-details/BlocksKanbanView";
import { ProjectTeamManager } from "@/components/project-details/ProjectTeamManager";
import { CreateTaskPlusDialog } from "@/components/project-details/CreateTaskPlusDialog";
import { TasksPlusOverview } from "@/components/project-details/TasksPlusOverview";
import { AddDeliverableDialog } from "@/components/project-details/AddDeliverableDialog";
import { AddTaskDialog } from "@/components/project-details/AddTaskDialog";
import { AssignMembersDialog } from "@/components/project-details/AssignMembersDialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

// ─── Color palette (used for Gantt) ───
const COLORS = [
  '#EF4444', '#F97316', '#EAB308', '#22C55E', '#14B8A6',
  '#3B82F6', '#6366F1', '#A855F7', '#EC4899', '#F43F5E',
  '#0EA5E9', '#84CC16', '#D946EF', '#FB923C', '#2DD4BF'
];
function getColor(i: number, c?: string | null) { return c || COLORS[i % COLORS.length]; }


// ─── Main Page ───
export default function ProjectDetails() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { project, isLoading, error, refetch } = useProjectDetails(id!);
  const { isReadOnly } = useProjectOwnership(id);
  const { canExecuteStages, canEditProject } = useSystemPermissions();
  const [showPMPOModal, setShowPMPOModal] = useState(false);
  const [updatingTaskId, setUpdatingTaskId] = useState<string | null>(null);
  const [activeAgentChat, setActiveAgentChat] = useState<{ agent: any; task: ProjectTask } | null>(null);
  const [editingDoc, setEditingDoc] = useState<any>(null);
  const [approvingDocId, setApprovingDocId] = useState<string | null>(null);
  const [selectedTask, setSelectedTask] = useState<ProjectTask | null>(null);
  const [viewMode, setViewMode] = useState<'blocks' | 'list' | 'kanban'>('blocks');
  const [showCreateTaskPlus, setShowCreateTaskPlus] = useState(false);
  const [showAddDeliverable, setShowAddDeliverable] = useState(false);
  const [addTaskTarget, setAddTaskTarget] = useState<{ deliverableId: string; deliverableName: string } | null>(null);
  const [assignMembersTarget, setAssignMembersTarget] = useState<{
    targetType: "deliverable" | "task";
    targetId: string;
    targetName: string;
    currentAssigneeIds: string[];
  } | null>(null);
  const [deleteDeliverableTarget, setDeleteDeliverableTarget] = useState<{ id: string; name: string } | null>(null);
  const [deletingDeliverable, setDeletingDeliverable] = useState(false);

  // ─── SharePoint folder sync: ensure folder structure exists ───
  const [sharepointSyncing, setSharepointSyncing] = useState(false);
  useEffect(() => {
    if (!project || !id) return;
    // Check if project is missing SharePoint folder references
    const p = project as any;
    if (!p.sharepoint_folder_id || !p.sharepoint_drive_id || !p.sharepoint_setup_folder_id) {
      // Only sync active projects (not drafts)
      if (p.status === 'active' || p.status === 'completed') {
        setSharepointSyncing(true);
        entityApi.projects.syncSharepoint(id)
          .then((result) => {
            if (result.data && !result.data.alreadySynced) {
              console.log('SharePoint folders created for project', id);
            }
          })
          .catch((err) => {
            console.error('SharePoint sync failed (non-critical):', err);
          })
          .finally(() => setSharepointSyncing(false));
      }
    }
  }, [project?.id, id]);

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

  // Fetch project files (uploaded documents)
  const { data: projectFiles = [] } = useQuery({
    queryKey: ['project-files', id],
    queryFn: async () => {
      const { data, error } = await entityApi.projectFiles.list(id!);
      if (error) throw error;
      return Array.isArray(data) ? data : data?.files || [];
    },
    enabled: !!id,
  });

  // ─── Update task status ───
  const handleUpdateTaskStatus = useCallback(async (taskId: string, newStatus: string) => {
    if (!canExecuteStages) {
      toast.error("You don't have permission to execute tasks");
      return;
    }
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
    if (!canExecuteStages) {
      toast.error("You don't have permission to execute tasks");
      return;
    }
    if (!task.template_agent_id) {
      toast.error('This task has no agent assigned. Cannot run.');
      return;
    }

    setUpdatingTaskId(task.id);
    try {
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

      await secureClient
        .from('project_tasks')
        .eq('id', task.id)
        .update({ status: 'in_progress' });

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

  // ─── Delete deliverable ───
  const handleDeleteDeliverable = useCallback(async () => {
    if (!deleteDeliverableTarget || !id || !project) return;
    setDeletingDeliverable(true);
    try {
      // Find the deliverable to get tasks with their sharepoint_folder_ids
      const targetDeliverable = project.deliverables?.find(
        (d: any) => d.id === deleteDeliverableTarget.id
      );
      const tasksToDelete = targetDeliverable?.project_tasks || [];

      // Background: delete SharePoint folders for each task (non-blocking)
      for (const task of tasksToDelete) {
        entityApi.projects.manageTaskFolder({
          project_id: id,
          task_id: task.id,
          action: 'delete',
        }).catch(err => console.error('SharePoint task folder delete failed:', err));
      }

      // Also delete the deliverable's SharePoint folder
      if ((targetDeliverable as any)?.sharepoint_folder_id) {
        entityApi.projects.manageTaskFolder({
          project_id: id,
          action: 'delete',
          folder_id: (targetDeliverable as any).sharepoint_folder_id,
        }).catch(err => console.error('SharePoint deliverable folder delete failed:', err));
      }

      // First delete tasks belonging to this deliverable
      const { error: tasksError } = await secureClient
        .from('project_tasks')
        .eq('deliverable_id', deleteDeliverableTarget.id)
        .delete();

      if (tasksError) throw tasksError;

      // Then delete the deliverable itself
      const { error: delError } = await secureClient
        .from('project_deliverables')
        .eq('id', deleteDeliverableTarget.id)
        .delete();

      if (delError) throw delError;

      // Background: regenerate project sheet
      entityApi.projects.regenerateProjectSheet(id)
        .catch(err => console.error('Project sheet regen failed:', err));

      toast.success(`Deliverable "${deleteDeliverableTarget.name}" deleted successfully`);
      refetch();
    } catch (err: any) {
      console.error('Error deleting deliverable:', err);
      toast.error(err.message || 'Failed to delete deliverable');
    } finally {
      setDeletingDeliverable(false);
      setDeleteDeliverableTarget(null);
    }
  }, [deleteDeliverableTarget, id, project, refetch]);

  useEffect(() => {
    if (project && !project.pm_po_id) setShowPMPOModal(true);
  }, [project]);

  if (isLoading) {
    return (
      <div className="min-h-full bg-background flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
          <p className="text-sm text-muted-foreground">Loading project details...</p>
        </div>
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
  const freeTasks = project.freeTasks || [];
  const allTasks = [...deliverables.flatMap(d => d.project_tasks || []), ...freeTasks];
  const allPlusTasks = allTasks.filter(t => t.is_plus);
  const completedTasks = allTasks.filter(t => t.status === 'completed');
  const overallProgress = allTasks.length > 0 ? Math.round((completedTasks.length / allTasks.length) * 100) : 0;

  const allEndDates = [
    ...allTasks.map(t => t.end_date).filter(Boolean),
    ...project.stages.map(s => s.fim_previsto).filter(Boolean)
  ].map(d => new Date(d!));
  const deliveryDate = allEndDates.length > 0 ? new Date(Math.max(...allEndDates.map(d => d.getTime()))) : null;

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

      <main className="w-full max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        <PageBreadcrumb items={[{ label: "Projects", href: "/projects" }, { label: project.nome }]} />

        {/* ─── PROJECT HEADER ─── */}
        <ProjectHeader
          project={project}
          overallProgress={overallProgress}
          deliveryDate={deliveryDate}
          isReadOnly={isReadOnly}
          canExecuteTasks={canExecuteStages}
          onAddDeliverable={() => setShowAddDeliverable(true)}
        />

        {/* ─── MAIN GRID ─── */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

          {/* ─── LEFT COLUMN (2/3) ─── */}
          <div className="lg:col-span-2 space-y-6">

            {/* PROGRESS DASHBOARD */}
            <ProgressDashboard project={project} />

            {/* TASKS PLUS OVERVIEW */}
            <TasksPlusOverview allTasks={allTasks} />

            {/* CRONOGRAMA */}
            <ProjectGanttChart project={project} />

            {/* ─── RUN YOUR PROJECT ─── */}
            <div className="space-y-4" id="run-project-section">
              <div className="rounded-2xl border border-border bg-card shadow-sm">
                {/* Section header */}
                <div className="px-6 py-4 border-b border-border bg-muted/30">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                    <div>
                      <h3 className="text-lg font-bold text-foreground flex items-center gap-2">
                        <Play className="h-5 w-5 text-primary" />
                        Run your project now
                      </h3>
                      <p className="text-sm text-muted-foreground">
                        Manage execution blocks, run tasks and generate documents
                      </p>
                    </div>
                    <div className="flex items-center gap-2 flex-wrap">
                      {/* View toggle */}
                      <div className="flex items-center rounded-lg border border-border bg-background p-0.5">
                        <button
                          onClick={() => setViewMode('blocks')}
                          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-all ${
                            viewMode === 'blocks'
                              ? 'bg-primary text-primary-foreground shadow-sm'
                              : 'text-muted-foreground hover:text-foreground'
                          }`}
                        >
                          <Layers className="h-3.5 w-3.5" /> Blocks
                        </button>
                        <button
                          onClick={() => setViewMode('list')}
                          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-all ${
                            viewMode === 'list'
                              ? 'bg-primary text-primary-foreground shadow-sm'
                              : 'text-muted-foreground hover:text-foreground'
                          }`}
                        >
                          <List className="h-3.5 w-3.5" /> List
                        </button>
                        <button
                          onClick={() => setViewMode('kanban')}
                          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-all ${
                            viewMode === 'kanban'
                              ? 'bg-primary text-primary-foreground shadow-sm'
                              : 'text-muted-foreground hover:text-foreground'
                          }`}
                        >
                          <LayoutGrid className="h-3.5 w-3.5" /> Status
                        </button>
                      </div>
                      <Button variant="outline" className="gap-2" size="sm" onClick={() => setShowAddDeliverable(true)}>
                        <Plus className="h-4 w-4" /> Add Block
                      </Button>
                      <Button
                        variant="default"
                        size="sm"
                        className="gap-2"
                        onClick={() => setShowCreateTaskPlus(true)}
                        disabled={deliverables.length === 0}
                      >
                        <Sparkles className="h-4 w-4" /> Task Plus
                      </Button>
                    </div>
                  </div>

                  {/* Allocated team row */}
                  {project.team_members.length > 0 && (
                    <div className="flex items-center gap-3 mt-3 pt-3 border-t border-border/50">
                      <span className="text-xs text-muted-foreground font-medium">Allocated Team</span>
                      <div className="flex -space-x-2">
                        {project.team_members.slice(0, 6).map((m) => (
                          <Avatar key={m.id} className="h-7 w-7 border-2 border-background">
                            <AvatarImage src={m.foto_perfil || undefined} alt={m.nome} />
                            <AvatarFallback className="text-[9px] bg-primary/10 text-primary">
                              {m.nome?.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase()}
                            </AvatarFallback>
                          </Avatar>
                        ))}
                        {project.team_members.length > 6 && (
                          <Avatar className="h-7 w-7 border-2 border-background">
                            <AvatarFallback className="text-[9px] bg-muted text-muted-foreground">+{project.team_members.length - 6}</AvatarFallback>
                          </Avatar>
                        )}
                      </div>
                      <span className="text-[10px] text-muted-foreground">{project.team_members.length} members</span>
                    </div>
                  )}
                </div>

                {/* Content */}
                <div className="p-5">
                  {/* Create Task Plus Dialog */}
                  <CreateTaskPlusDialog
                    open={showCreateTaskPlus}
                    onOpenChange={setShowCreateTaskPlus}
                    projectId={id!}
                    deliverables={deliverables}
                    onCreated={() => { refetch(); refetchDocs(); }}
                  />

                  {/* BLOCKS VIEW (default) */}
                  {viewMode === 'blocks' ? (
                    <BlocksKanbanView
                      blocks={deliverables}
                      teamMembers={project.team_members}
                      canExecuteTasks={canExecuteStages}
                      canEditProject={!isReadOnly && canEditProject}
                      onTaskClick={(task) => setSelectedTask(task)}
                      onRunTask={handleRunTask}
                      onAddTask={(blockId, blockName) =>
                        setAddTaskTarget({ deliverableId: blockId, deliverableName: blockName })
                      }
                      onAssignMembers={(type, tid, name, ids) =>
                        setAssignMembersTarget({ targetType: type, targetId: tid, targetName: name, currentAssigneeIds: ids })
                      }
                      onAddBlock={() => setShowAddDeliverable(true)}
                      onDeleteBlock={canEditProject ? (bid, bname) => setDeleteDeliverableTarget({ id: bid, name: bname }) : undefined}
                      updatingTaskId={updatingTaskId}
                    />
                  ) : viewMode === 'kanban' ? (
                    <TaskKanbanBoard
                      deliverables={deliverables}
                      teamMembers={project.team_members}
                      onRefresh={() => { refetch(); refetchDocs(); }}
                      canExecuteTasks={canExecuteStages}
                    />
                  ) : (
                    /* LIST VIEW - DELIVERABLE CARDS WITH DND (legacy) */
                    deliverables.length > 0 || freeTasks.length > 0 ? (
                      <DeliverableListDnD
                        deliverables={deliverables}
                        freeTasks={freeTasks}
                        projectId={id!}
                        onRefresh={() => { refetch(); refetchDocs(); }}
                        onTaskClick={(task) => setSelectedTask(task)}
                        renderStageCard={(d, i) => (
                          <StageCard key={d.id} deliverable={d} index={i}
                            teamMembers={project.team_members} projectId={id!}
                            agentDocs={agentDocs}
                            onRunTask={handleRunTask}
                            onUpdateTaskStatus={handleUpdateTaskStatus}
                            updatingTaskId={updatingTaskId}
                            canExecuteTasks={canExecuteStages}
                            onViewDoc={(doc) => window.open(`/documents/${doc.id}`, '_blank')}
                            onEditDoc={canEditProject ? (doc) => setEditingDoc(doc) : undefined}
                            onApproveDoc={handleApproveDoc}
                            approvingDocId={approvingDocId}
                            onTaskClick={(task) => setSelectedTask(task)}
                            onAddTask={(delId, delName) => setAddTaskTarget({ deliverableId: delId, deliverableName: delName })}
                            onAssignMembers={(type, id, name, ids) => setAssignMembersTarget({ targetType: type, targetId: id, targetName: name, currentAssigneeIds: ids })}
                            onDeleteDeliverable={canEditProject ? (delId, delName) => setDeleteDeliverableTarget({ id: delId, name: delName }) : undefined}
                            enableDragTasks
                          />
                        )}
                      />
                    ) : (
                      <div className="text-center py-10 text-muted-foreground">
                        <Layers className="h-10 w-10 mx-auto mb-3 opacity-40" />
                        <p className="font-medium">No blocks added yet</p>
                        <p className="text-sm mt-1">Add a block to start running your project.</p>
                        <Button variant="outline" className="gap-2 mt-4" size="sm" onClick={() => setShowAddDeliverable(true)}>
                          <Plus className="h-4 w-4" /> Add Block
                        </Button>
                      </div>
                    )
                  )}
                </div>
              </div>
            </div>

            {/* Project Files */}
            <div className="rounded-2xl border border-border bg-card shadow-sm overflow-hidden">
              <div className="px-6 py-4 border-b border-border bg-muted/30">
                <h3 className="text-lg font-bold text-foreground flex items-center gap-2">
                  <FileText className="h-5 w-5 text-primary" />
                  Project Files
                </h3>
                <p className="text-sm text-muted-foreground">Centralized file management for this project</p>
              </div>
              <div className="p-5">
                <ProjectFilesManager projectId={id!} deliverables={deliverables} />
              </div>
            </div>
          </div>

          {/* ─── RIGHT SIDEBAR (1/3) ─── */}
          <div className="lg:col-span-1 space-y-5">

            {/* Generated Documents (AI Agents) */}
            <div className="rounded-2xl border border-border bg-card shadow-sm overflow-hidden">
              <div className="px-4 py-3 border-b border-border bg-muted/30 flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center">
                  <FileText className="h-4 w-4 text-primary" />
                </div>
                <div>
                  <h4 className="font-semibold text-sm">Generated Documents</h4>
                  <p className="text-[10px] text-muted-foreground">Documents created by AI agents</p>
                </div>
              </div>
              <div className="p-4">
                <GeneratedDocuments projectId={id!} />
              </div>
            </div>

            {/* Chat Brain Documents */}
            <div className="rounded-2xl border border-border bg-card shadow-sm overflow-hidden">
              <div className="px-4 py-3 border-b border-border bg-muted/30 flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center">
                  <Brain className="h-4 w-4 text-primary" />
                </div>
                <div>
                  <h4 className="font-semibold text-sm">Chat Brain Documents</h4>
                  <p className="text-[10px] text-muted-foreground">Documents generated in Chat Brain</p>
                </div>
              </div>
              <div className="p-4">
                <ChatBrainDocuments
                  projectId={id!}
                  projectName={project.nome}
                  clientName={project.cliente || undefined}
                />
              </div>
            </div>

            {/* Allocated Team */}
            <ProjectTeamManager
              projectId={id!}
              teamMembers={project.team_members}
              deliverables={deliverables}
              canEdit={!isReadOnly && canEditProject}
              onRefresh={refetch}
            />

            {/* Quick Summary */}
            <div className="rounded-2xl border border-border bg-card shadow-sm overflow-hidden">
              <div className="px-4 py-3 border-b border-border bg-muted/30">
                <h4 className="font-semibold text-sm flex items-center gap-2">
                  <Eye className="h-4 w-4 text-primary" />
                  Quick Summary
                </h4>
              </div>
              <div className="p-4 space-y-3 text-sm">
                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-lg bg-muted/40 p-2.5">
                    <p className="text-[10px] text-muted-foreground uppercase tracking-wider">Client</p>
                    <p className="font-medium text-xs mt-0.5">{project.cliente || '—'}</p>
                  </div>
                  <div className="rounded-lg bg-muted/40 p-2.5">
                    <p className="text-[10px] text-muted-foreground uppercase tracking-wider">Sector</p>
                    <p className="font-medium text-xs mt-0.5">{project.tipo_projeto || '—'}</p>
                  </div>
                </div>
                {allMethodologies.length > 0 && (
                  <div className="rounded-lg bg-muted/40 p-2.5">
                    <p className="text-[10px] text-muted-foreground uppercase tracking-wider mb-1">Methodologies</p>
                    <div className="space-y-1">
                      {allMethodologies.map((pm) => (
                        <div key={pm.id} className="flex items-center gap-1.5">
                          <Layers className="h-3 w-3 text-primary" />
                          <span className="font-medium text-xs text-primary">{pm.methodologies?.name}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
                {deliverables.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-[10px] text-muted-foreground uppercase tracking-wider">Deliverables</p>
                    {deliverables.map((d, i) => {
                      const t = d.project_tasks || [];
                      const comp = t.filter(x => x.status === 'completed').length;
                      const pct = t.length > 0 ? Math.round((comp / t.length) * 100) : 0;
                      return (
                        <div key={d.id} className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <div className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: getColor(i, d.color) }} />
                            <span className="text-xs truncate">{d.name}</span>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <Progress value={pct} className="h-1.5 w-12" />
                            <span className="text-[10px] text-muted-foreground font-medium w-8 text-right">{pct}%</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
                <Button 
                  variant="outline" 
                  size="sm" 
                  className="w-full gap-2 mt-2"
                  onClick={() => window.open(`/projects/${project.id}/preview`, "_blank")}
                >
                  <Eye className="h-3.5 w-3.5" /> Open Client Preview
                </Button>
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

      {/* Task Detail Modal */}
      <TaskDetailModal
        open={!!selectedTask}
        onOpenChange={(open) => { if (!open) setSelectedTask(null); }}
        task={selectedTask}
        teamMembers={project?.team_members || []}
        agentDocs={agentDocs}
        projectId={id!}
        onRunTask={handleRunTask}
        onUpdateTaskStatus={handleUpdateTaskStatus}
        updatingTaskId={updatingTaskId}
        onViewDoc={(doc) => window.open(`/documents/${doc.id}`, '_blank')}
        onEditDoc={canEditProject ? (doc) => setEditingDoc(doc) : undefined}
        onApproveDoc={handleApproveDoc}
        approvingDocId={approvingDocId}
        onRefresh={refetch}
      />

      {/* Add Deliverable Dialog */}
      <AddDeliverableDialog
        open={showAddDeliverable}
        onOpenChange={setShowAddDeliverable}
        projectId={id!}
        existingDeliverableIds={deliverables.map(d => d.id)}
        onAdded={() => { refetch(); refetchDocs(); }}
      />

      {/* Add Task Dialog */}
      {addTaskTarget && (
        <AddTaskDialog
          open={!!addTaskTarget}
          onOpenChange={(open) => { if (!open) setAddTaskTarget(null); }}
          projectId={id!}
          deliverableId={addTaskTarget.deliverableId}
          deliverableName={addTaskTarget.deliverableName}
          existingTaskAgentIds={
            deliverables
              .find(d => d.id === addTaskTarget.deliverableId)
              ?.project_tasks?.map(t => t.template_agent_id || '') || []
          }
          onAdded={() => { refetch(); }}
        />
      )}

      {/* Assign Members Dialog */}
      {assignMembersTarget && project && (
        <AssignMembersDialog
          open={!!assignMembersTarget}
          onOpenChange={(open) => { if (!open) setAssignMembersTarget(null); }}
          targetType={assignMembersTarget.targetType}
          targetId={assignMembersTarget.targetId}
          targetName={assignMembersTarget.targetName}
          projectId={id}
          teamMembers={project.team_members}
          currentAssigneeIds={assignMembersTarget.currentAssigneeIds}
          onRefresh={() => { refetch(); refetchDocs(); }}
        />
      )}


      <AlertDialog open={!!deleteDeliverableTarget} onOpenChange={() => setDeleteDeliverableTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Deliverable?</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete "{deleteDeliverableTarget?.name}"? This will also remove all tasks and associated data. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deletingDeliverable}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteDeliverable}
              disabled={deletingDeliverable}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deletingDeliverable ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
