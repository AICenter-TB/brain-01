import React, { useState, useEffect, useMemo } from "react";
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
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Calendar, Users, Target, Brain, Kanban as KanbanIcon,
  MessageSquare, Upload, AlertCircle, ChevronDown, Plus,
  FileText, Layers, Clock
} from "lucide-react";
import { secureClient } from "@/lib/secureClient";

// ─── Deliverable colors palette ───
const DELIVERABLE_COLORS = [
  '#EF4444', '#F97316', '#EAB308', '#22C55E', '#14B8A6',
  '#3B82F6', '#6366F1', '#A855F7', '#EC4899', '#F43F5E',
  '#0EA5E9', '#84CC16', '#D946EF', '#FB923C', '#2DD4BF'
];

function getDeliverableColor(index: number, color?: string): string {
  if (color) return color;
  return DELIVERABLE_COLORS[index % DELIVERABLE_COLORS.length];
}

// ─── Deliverable Card Component ───
function DeliverableCard({
  deliverable,
  index,
  teamMembers,
  projectId
}: {
  deliverable: ProjectDeliverable;
  index: number;
  teamMembers: any[];
  projectId: string;
}) {
  const [expanded, setExpanded] = useState(false);
  const color = getDeliverableColor(index, deliverable.color ?? undefined);

  const tasks = deliverable.project_tasks || [];
  const totalTasks = tasks.length;
  const completedTasks = tasks.filter(t => t.status === 'completed').length;
  const plusTasks = tasks.filter(t => t.is_plus);
  const completedPlusTasks = plusTasks.filter(t => t.status === 'completed').length;
  const progress = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

  // Get unique assignees
  const assigneeIds = [...new Set(tasks.map(t => t.assignee_id).filter(Boolean))];
  const assignees = assigneeIds.map(id => teamMembers.find(m => {
    // Match by profile id or email
    return m.email === id || m.id === id;
  })).filter(Boolean);

  return (
    <div className="rounded-xl border border-border bg-card shadow-sm overflow-hidden">
      <div className="p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            {/* Deliverable icon */}
            <div
              className="w-10 h-10 rounded-lg flex items-center justify-center flex-shrink-0"
              style={{ backgroundColor: `${color}20` }}
            >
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
              </div>
            </div>
          </div>

          {/* Progress */}
          <div className="flex items-center gap-3 flex-shrink-0">
            <div className="text-right text-sm">
              <span className="font-semibold">{progress}%</span>
              <span className="text-muted-foreground ml-1">complete</span>
            </div>
            <div className="w-20">
              <Progress value={progress} className="h-2" style={{
                ['--progress-color' as any]: color
              }} />
            </div>
            <button
              onClick={() => setExpanded(!expanded)}
              className="p-1 rounded-md hover:bg-muted transition-colors"
            >
              <ChevronDown className={`h-5 w-5 text-muted-foreground transition-transform ${expanded ? 'rotate-180' : ''}`} />
            </button>
          </div>
        </div>

        {/* Description */}
        {deliverable.description && (
          <p className="text-sm text-muted-foreground mt-2 ml-[52px]">
            {deliverable.description}
          </p>
        )}

        {/* Stats row */}
        <div className="flex items-center justify-between mt-3 ml-[52px]">
          <div className="text-xs text-muted-foreground">
            {completedTasks}/{totalTasks} deliverable completed
          </div>
        </div>

        {/* Team avatars */}
        {assignees.length > 0 && (
          <div className="flex items-center gap-1 mt-3 ml-[52px]">
            {assignees.slice(0, 5).map((member: any, i: number) => (
              <Avatar key={i} className="h-7 w-7 border-2 border-background -ml-1 first:ml-0">
                <AvatarFallback className="text-[10px] bg-primary/10 text-primary">
                  {member.nome?.split(' ').map((n: string) => n[0]).join('').slice(0, 2).toUpperCase()}
                </AvatarFallback>
              </Avatar>
            ))}
            {assignees.length > 5 && (
              <span className="text-xs text-muted-foreground ml-1">+{assignees.length - 5}</span>
            )}
          </div>
        )}
      </div>

      {/* Expanded content - upload button */}
      {expanded && (
        <div className="border-t border-border px-5 py-3 bg-muted/30">
          <div className="space-y-3">
            {/* Tasks list */}
            {tasks.length > 0 && (
              <div className="space-y-1">
                {tasks.map((task) => (
                  <div key={task.id} className="flex items-center justify-between py-1.5 px-2 rounded-md hover:bg-muted/50 text-sm">
                    <div className="flex items-center gap-2">
                      <div className={`w-2 h-2 rounded-full ${task.status === 'completed' ? 'bg-green-500' : 'bg-muted-foreground/30'}`} />
                      <span className={task.status === 'completed' ? 'line-through text-muted-foreground' : ''}>
                        {task.name}
                      </span>
                      {task.is_plus && <Badge variant="outline" className="text-[10px] px-1 py-0">Plus</Badge>}
                    </div>
                    <Badge variant="outline" className="text-[10px]">{task.status}</Badge>
                  </div>
                ))}
              </div>
            )}
            <Button variant="outline" className="w-full gap-2 text-sm" size="sm">
              <Upload className="h-4 w-4" />
              Upload Document
            </Button>
          </div>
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

  useEffect(() => {
    if (project && !project.pm_po_id) {
      setShowPMPOModal(true);
    }
  }, [project]);

  if (isLoading) {
    return (
      <div className="min-h-full bg-background">
        <main className="container mx-auto px-4 py-8">
          <div className="text-center py-8">
            <p className="text-muted-foreground">Loading project details...</p>
          </div>
        </main>
      </div>
    );
  }

  if (error || !project) {
    return (
      <div className="min-h-full bg-background">
        <main className="container mx-auto px-4 py-8">
          <div className="text-center py-8">
            <p className="text-muted-foreground">Project not found or error loading project.</p>
            <Button onClick={() => navigate('/projects')} className="mt-4">Back to Projects</Button>
          </div>
        </main>
      </div>
    );
  }

  // ─── Computed values ───
  const methodology = project.methodologies?.[0]?.methodologies;
  const deliverables = project.deliverables || [];
  const allTasks = deliverables.flatMap(d => d.project_tasks || []);
  const allPlusTasks = allTasks.filter(t => t.is_plus);
  const completedTasks = allTasks.filter(t => t.status === 'completed');
  const completedPlusTasks = allPlusTasks.filter(t => t.status === 'completed');
  const completedDeliverables = deliverables.filter(d => {
    const tasks = d.project_tasks || [];
    return tasks.length > 0 && tasks.every(t => t.status === 'completed');
  });
  const overallProgress = allTasks.length > 0
    ? Math.round((completedTasks.length / allTasks.length) * 100)
    : 0;

  // Delivery date = latest end_date from tasks or stages
  const allEndDates = [
    ...allTasks.map(t => t.end_date).filter(Boolean),
    ...project.stages.map(s => s.fim_previsto).filter(Boolean)
  ].map(d => new Date(d!));
  const deliveryDate = allEndDates.length > 0
    ? new Date(Math.max(...allEndDates.map(d => d.getTime())))
    : null;

  // Stages as journey
  const stageNames = project.stages.map(s => s.nome);

  return (
    <div className="min-h-full bg-muted/30 w-full">
      <SelectPMPOModal
        open={showPMPOModal}
        onClose={() => { setShowPMPOModal(false); refetch(); }}
        projectId={id!}
        currentPMPO={project?.pm_po_id}
      />

      <main className="w-full max-w-7xl mx-auto px-4 py-6 space-y-6">
        {/* Breadcrumb */}
        <PageBreadcrumb
          items={[
            { label: "Projects", href: "/projects" },
            { label: project.nome }
          ]}
        />

        {/* Top Action Buttons */}
        <div className="flex items-center justify-between">
          <div />
          <div className="flex gap-2">
            <Button onClick={() => navigate(`/projects/${id}/kanban`)} variant="outline" size="sm" className="gap-2">
              <KanbanIcon className="h-4 w-4" /> Kanban
            </Button>
            <Button onClick={() => navigate(`/projects/${id}/messages`)} variant="outline" size="sm" className="gap-2">
              <MessageSquare className="h-4 w-4" /> Messages
            </Button>
            <Button onClick={() => navigate(`/projects/${id}/mindmap`)} size="sm" className="gap-2">
              <Brain className="h-4 w-4" /> Open Mind Map
            </Button>
          </div>
        </div>

        {isReadOnly && (
          <Alert className="border-amber-200 bg-amber-50">
            <AlertCircle className="h-4 w-4 text-amber-600" />
            <AlertDescription className="text-amber-800">
              Você está visualizando este projeto no modo somente leitura.
            </AlertDescription>
          </Alert>
        )}

        {/* ─── HEADER SECTION ─── */}
        <div className="space-y-3">
          <div className="flex items-center gap-3">
            <h1 className="text-3xl font-bold text-foreground">{project.nome}</h1>
            <Badge className="bg-primary/10 text-primary border-primary/20">{project.status}</Badge>
          </div>
          {project.cliente && (
            <p className="text-lg text-muted-foreground">{project.cliente}</p>
          )}
          {project.tipo_projeto && (
            <Badge className="bg-primary text-primary-foreground">{project.tipo_projeto}</Badge>
          )}
          {project.descricao && (
            <p className="text-muted-foreground max-w-3xl leading-relaxed">{project.descricao}</p>
          )}
        </div>

        {/* ─── METHODOLOGY & PROGRESS ROW ─── */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Methodology Card */}
          <div className="rounded-xl border-2 border-primary/30 bg-card p-5">
            <p className="text-xs text-muted-foreground uppercase tracking-wider mb-2">Methodology:</p>
            {methodology ? (
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  {methodology.icon_url ? (
                    <img src={methodology.icon_url} alt="" className="w-6 h-6" />
                  ) : (
                    <Layers className="w-5 h-5 text-primary" />
                  )}
                  <span className="text-lg font-bold text-primary">{methodology.name}</span>
                </div>
                {methodology.description && (
                  <p className="text-sm text-muted-foreground">{methodology.description}</p>
                )}
                {stageNames.length > 0 && (
                  <p className="text-xs text-muted-foreground">
                    {stageNames.join(' → ')}
                  </p>
                )}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">No methodology assigned</p>
            )}
          </div>

          {/* Progress & Delivery Card */}
          <div className="rounded-xl border border-border bg-card p-5">
            <p className="text-xs text-muted-foreground uppercase tracking-wider mb-3">Progress & Delivery:</p>
            <div className="flex items-center gap-6">
              <div className="space-y-1">
                <p className="text-sm text-muted-foreground">Delivery Project:</p>
                <p className="text-sm font-semibold text-primary">
                  {deliveryDate
                    ? deliveryDate.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })
                    : 'Not set'}
                </p>
              </div>
              <div className="flex-1 space-y-2">
                <div className="flex items-end gap-2">
                  <span className="text-4xl font-black text-primary">{overallProgress}%</span>
                </div>
                <Progress value={overallProgress} className="h-3" />
              </div>
            </div>
            <div className="grid grid-cols-3 gap-4 mt-4 pt-3 border-t border-border">
              <div className="text-center">
                <p className="text-lg font-bold">{completedTasks.length}/{allTasks.length}</p>
                <p className="text-[11px] text-muted-foreground">Tasks Completed</p>
              </div>
              <div className="text-center">
                <p className="text-lg font-bold">{completedPlusTasks.length}/{allPlusTasks.length}</p>
                <p className="text-[11px] text-muted-foreground">Tasks Plus Completed</p>
              </div>
              <div className="text-center">
                <p className="text-lg font-bold">{completedDeliverables.length}/{deliverables.length}</p>
                <p className="text-[11px] text-muted-foreground">Deliverables Completed</p>
              </div>
            </div>
          </div>
        </div>

        {/* Add Methodology button */}
        {!methodology && (
          <Button variant="outline" className="gap-2" size="sm">
            <Plus className="h-4 w-4" /> Add Methodology
          </Button>
        )}

        {/* ─── MAIN CONTENT (LEFT + RIGHT SIDEBAR) ─── */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

          {/* ─── LEFT COLUMN ─── */}
          <div className="lg:col-span-2 space-y-4">

            {/* Project Overview accordion */}
            <Accordion type="multiple" defaultValue={["overview"]}>
              <AccordionItem value="overview" className="border rounded-xl bg-card">
                <AccordionTrigger className="px-5 py-4 hover:no-underline">
                  <div className="text-left">
                    <h3 className="font-semibold text-lg">Project Overview</h3>
                    <p className="text-sm text-muted-foreground font-normal">Follow the project's progress.</p>
                  </div>
                </AccordionTrigger>
                <AccordionContent className="px-5 pb-5">
                  <div className="space-y-4">
                    {/* Stages timeline */}
                    {project.stages.map((stage, idx) => {
                      const isCompleted = stage.status === 'completed';
                      const isInProgress = stage.status === 'in_progress' ||
                        (!isCompleted && new Date(stage.inicio) <= new Date() && new Date() <= new Date(stage.fim_previsto));
                      return (
                        <div key={stage.id} className="flex items-start gap-3">
                          <div className={`w-3 h-3 rounded-full mt-1.5 flex-shrink-0 ${isCompleted ? 'bg-green-500' : isInProgress ? 'bg-primary' : 'bg-muted-foreground/30'}`} />
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="font-medium text-sm">{stage.nome}</span>
                              <Badge variant="outline" className="text-[10px]">{stage.status || 'pending'}</Badge>
                            </div>
                            {stage.descricao && <p className="text-xs text-muted-foreground mt-0.5">{stage.descricao}</p>}
                            <p className="text-[11px] text-muted-foreground mt-0.5">
                              {new Date(stage.inicio).toLocaleDateString()} - {new Date(stage.fim_previsto).toLocaleDateString()}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </AccordionContent>
              </AccordionItem>

              {/* Cronograma */}
              <AccordionItem value="cronograma" className="border rounded-xl bg-card mt-4">
                <AccordionTrigger className="px-5 py-4 hover:no-underline">
                  <div className="text-left">
                    <h3 className="font-semibold text-lg">Cronograma Project Framework</h3>
                    <p className="text-sm text-muted-foreground font-normal">Graphic representation of project stages</p>
                  </div>
                </AccordionTrigger>
                <AccordionContent className="px-5 pb-5">
                  <div className="space-y-2">
                    {project.stages.map((stage, idx) => {
                      const startDate = new Date(stage.inicio);
                      const endDate = new Date(stage.fim_previsto);
                      const allStart = project.stages.length > 0
                        ? new Date(Math.min(...project.stages.map(s => new Date(s.inicio).getTime())))
                        : startDate;
                      const allEnd = project.stages.length > 0
                        ? new Date(Math.max(...project.stages.map(s => new Date(s.fim_previsto).getTime())))
                        : endDate;
                      const totalRange = allEnd.getTime() - allStart.getTime() || 1;
                      const left = ((startDate.getTime() - allStart.getTime()) / totalRange) * 100;
                      const width = Math.max(((endDate.getTime() - startDate.getTime()) / totalRange) * 100, 3);

                      return (
                        <div key={stage.id} className="flex items-center gap-3">
                          <span className="text-xs w-28 truncate text-muted-foreground">{stage.nome}</span>
                          <div className="flex-1 h-6 bg-muted/50 rounded relative">
                            <div
                              className="absolute h-full rounded"
                              style={{
                                left: `${left}%`,
                                width: `${width}%`,
                                backgroundColor: DELIVERABLE_COLORS[idx % DELIVERABLE_COLORS.length]
                              }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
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
                      {project.team_members.slice(0, 6).map((member, i) => (
                        <Avatar key={member.id} className="h-8 w-8 border-2 border-background">
                          <AvatarFallback className="text-[10px] bg-primary/10 text-primary">
                            {member.nome?.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase()}
                          </AvatarFallback>
                        </Avatar>
                      ))}
                      {project.team_members.length > 6 && (
                        <Avatar className="h-8 w-8 border-2 border-background">
                          <AvatarFallback className="text-[10px] bg-muted text-muted-foreground">
                            +{project.team_members.length - 6}
                          </AvatarFallback>
                        </Avatar>
                      )}
                    </div>
                  </div>
                </div>
                <Button variant="outline" className="gap-2" size="sm">
                  <Plus className="h-4 w-4" /> Add Deliverable
                </Button>
              </div>

              {/* ─── DELIVERABLE CARDS ─── */}
              {deliverables.length > 0 ? (
                <div className="space-y-4">
                  {deliverables.map((deliverable, index) => (
                    <DeliverableCard
                      key={deliverable.id}
                      deliverable={deliverable}
                      index={index}
                      teamMembers={project.team_members}
                      projectId={id!}
                    />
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

            {/* Upload Files section */}
            <div className="rounded-xl border border-border bg-card p-5 space-y-3">
              <h3 className="font-semibold text-lg">Upload Files</h3>
              <p className="text-sm text-muted-foreground">List of bakers involved in similar projects</p>
              <DocumentUpload projectId={id!} />
            </div>
          </div>

          {/* ─── RIGHT SIDEBAR ─── */}
          <div className="lg:col-span-1 space-y-4">

            {/* Project Assistant Chat */}
            <div className="rounded-xl border border-border bg-card overflow-hidden flex flex-col" style={{ height: '400px' }}>
              <div className="px-4 py-3 border-b border-border flex items-center gap-2">
                <Brain className="h-5 w-5 text-primary" />
                <div>
                  <h4 className="font-semibold text-sm">Project Assistent</h4>
                  <p className="text-[11px] text-muted-foreground">Ask questions about this project</p>
                </div>
              </div>
              <div className="flex-1 min-h-0">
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
                {methodology && (
                  <div>
                    <p className="text-[11px] text-muted-foreground">Methodology</p>
                    <div className="flex items-center gap-1.5 mt-0.5">
                      <Layers className="h-4 w-4 text-primary" />
                      <span className="font-medium text-primary">{methodology.name}</span>
                    </div>
                  </div>
                )}
                {deliverables.length > 0 && (
                  <div>
                    <p className="text-[11px] text-muted-foreground">Deliverables</p>
                    <div className="space-y-1 mt-1">
                      {deliverables.map((d, i) => (
                        <div key={d.id} className="flex items-center gap-1.5">
                          <div className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: getDeliverableColor(i, d.color ?? undefined) }} />
                          <span className="text-xs">{d.name}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
                {allTasks.length > 0 && (
                  <>
                    <div>
                      <p className="text-[11px] text-muted-foreground">Tasks select</p>
                      <div className="space-y-0.5 mt-1">
                        {allTasks.filter(t => !t.is_plus).slice(0, 5).map(t => (
                          <p key={t.id} className="text-xs flex items-center gap-1">
                            <span className="text-muted-foreground">•</span> {t.name}
                          </p>
                        ))}
                      </div>
                    </div>
                    {allPlusTasks.length > 0 && (
                      <div>
                        <p className="text-[11px] text-muted-foreground">Tasks Plus</p>
                        <div className="space-y-0.5 mt-1">
                          {allPlusTasks.slice(0, 5).map(t => (
                            <p key={t.id} className="text-xs flex items-center gap-1">
                              <span className="text-muted-foreground">•</span> {t.name}
                            </p>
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
                {project.team_members.map((member) => (
                  <div key={member.id} className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Avatar className="h-8 w-8">
                        <AvatarFallback className="text-[10px] bg-primary/10 text-primary">
                          {member.nome?.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase()}
                        </AvatarFallback>
                      </Avatar>
                      <span className="text-sm font-medium">{member.nome}</span>
                    </div>
                    <Badge variant="secondary" className="text-[10px]">{member.papel || member.cargo}</Badge>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
