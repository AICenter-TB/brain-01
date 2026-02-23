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
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { secureClient } from "@/lib/secureClient";
import { useQuery } from "@tanstack/react-query";
import {
  Calendar, Users, Target, Brain, Kanban as KanbanIcon,
  MessageSquare, Upload, AlertCircle, ChevronDown, Plus,
  FileText, Layers, Clock, Play, Eye
} from "lucide-react";
import { AgentResultsDialog } from "@/components/AgentResultsDialog";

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
  deliverable, index, teamMembers, projectId, agentDocs, projectActions
}: {
  deliverable: ProjectDeliverable; index: number; teamMembers: any[];
  projectId: string; agentDocs: any[]; projectActions: any[];
}) {
  const [expanded, setExpanded] = useState(false);
  const color = getColor(index, deliverable.color);
  const tasks = deliverable.project_tasks || [];
  const totalTasks = tasks.length;
  const completedTasks = tasks.filter(t => t.status === 'completed').length;
  const progress = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;
  
  // Get assignees from team
  const assigneeIds = [...new Set(tasks.map(t => t.assignee_id).filter(Boolean))];
  const assignees = assigneeIds.map(id => teamMembers.find(m => m.id === id || m.email === id)).filter(Boolean);

  // Filter agent docs for tasks in this deliverable
  // For now show all docs related to this project since we don't have deliverable-level linking
  const deliverableTaskIds = tasks.map(t => t.id);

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
                <Badge variant="secondary" className="text-xs">{totalTasks} tasks</Badge>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-3 flex-shrink-0">
            <div className="text-right text-sm">
              <span className="font-semibold">{progress}%</span>
              <span className="text-muted-foreground ml-1 text-xs">complete</span>
              <p className="text-[11px] text-muted-foreground">{completedTasks}/{totalTasks} deliverable completed</p>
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

        {/* Team avatars */}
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

        {/* Upload Document button always visible */}
        <div className="mt-3 ml-[52px]">
          <Button variant="outline" className="w-full gap-2 text-sm" size="sm">
            <Upload className="h-4 w-4" /> Upload Document
          </Button>
        </div>
      </div>

      {/* Expanded: Documents + Agent Tasks */}
      {expanded && (
        <div className="border-t border-border px-5 py-4 bg-muted/20 space-y-4">
          <h5 className="font-semibold text-sm">Documents</h5>

          {/* Tasks / Agents inside deliverable */}
          {tasks.length > 0 ? (
            <div className="space-y-3">
              {tasks.map((task) => (
                <TaskAgentCard key={task.id} task={task} projectId={projectId}
                  agentDocs={agentDocs} teamMembers={teamMembers} />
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
function TaskAgentCard({ task, projectId, agentDocs, teamMembers }: {
  task: ProjectTask; projectId: string; agentDocs: any[]; teamMembers: any[];
}) {
  const [expanded, setExpanded] = useState(false);
  // Find agent docs that may relate to this task (by template_agent_id matching)
  const relatedDocs = agentDocs.filter(d => d.agent_name === task.name || d.title?.includes(task.name));
  
  const statusColor = task.status === 'completed' ? 'bg-green-100 text-green-700' :
    task.status === 'in_progress' ? 'bg-blue-100 text-blue-700' : 'bg-muted text-muted-foreground';

  return (
    <div className="rounded-lg border border-border bg-card overflow-hidden">
      <div className="p-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0">
            <Brain className="h-4 w-4 text-primary" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-medium text-sm">{task.name}</span>
              {task.is_plus && <Badge variant="outline" className="text-[10px] px-1.5 py-0 border-primary/30 text-primary">Plus</Badge>}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2 flex-shrink-0">
          <Badge className={`text-[10px] ${statusColor} border-0`}>
            {task.status || 'pending'}
          </Badge>
          {task.status !== 'completed' && (
            <Button size="sm" variant="default" className="h-7 text-xs gap-1.5">
              <Play className="h-3 w-3" /> Run Task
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

      {/* Expanded: show generated documents */}
      {expanded && relatedDocs.length > 0 && (
        <div className="border-t border-border px-3 py-2 space-y-1.5 bg-muted/30">
          {relatedDocs.map((doc: any) => (
            <div key={doc.id} className="flex items-center justify-between text-xs p-2 rounded bg-background border border-border">
              <div className="flex items-center gap-2">
                <FileText className="h-3.5 w-3.5 text-muted-foreground" />
                <span>{doc.title}</span>
              </div>
              <div className="flex items-center gap-2">
                <Badge variant="outline" className="text-[9px]">{doc.document_type}</Badge>
                <span className="text-muted-foreground">{new Date(doc.created_at).toLocaleDateString()}</span>
              </div>
            </div>
          ))}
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

  // Fetch agent documents for this project
  const { data: agentDocs = [] } = useQuery({
    queryKey: ['project-agent-docs', id],
    queryFn: async () => {
      const { data } = await secureClient
        .from('agent_documents')
        .select('id, title, status, document_type, created_at, agent_id, agents(name, icon, color, icone_url)')
        .eq('project_id', id!)
        .order('created_at', { ascending: false })
        .execute();
      return (data || []).map((d: any) => ({ ...d, agent_name: d.agents?.name }));
    },
    enabled: !!id,
  });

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
  const methodology = allMethodologies[0]?.methodologies;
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

  // Cronograma months
  const allStageDates = project.stages.flatMap(s => [new Date(s.inicio), new Date(s.fim_previsto)]);
  const cronoStart = allStageDates.length > 0 ? new Date(Math.min(...allStageDates.map(d => d.getTime()))) : new Date();
  const cronoEnd = allStageDates.length > 0 ? new Date(Math.max(...allStageDates.map(d => d.getTime()))) : new Date();
  
  // Generate month labels
  const months: { label: string; start: Date; end: Date }[] = [];
  if (allStageDates.length > 0) {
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

  return (
    <div className="min-h-full bg-muted/30 w-full">
      <SelectPMPOModal open={showPMPOModal} onClose={() => { setShowPMPOModal(false); refetch(); }}
        projectId={id!} currentPMPO={project?.pm_po_id} />

      <main className="w-full max-w-7xl mx-auto px-4 py-6 space-y-6">
        <PageBreadcrumb items={[{ label: "Projects", href: "/projects" }, { label: project.nome }]} />

        {/* Top buttons */}
        <div className="flex items-center justify-end gap-2">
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

        {isReadOnly && (
          <Alert className="border-amber-200 bg-amber-50">
            <AlertCircle className="h-4 w-4 text-amber-600" />
            <AlertDescription className="text-amber-800">
              Visualização somente leitura.
            </AlertDescription>
          </Alert>
        )}

        {/* ─── HEADER ─── */}
        <div className="space-y-2">
          <div className="flex items-center gap-3">
            <h1 className="text-3xl font-bold text-foreground">{project.nome}</h1>
            <Badge className="bg-green-100 text-green-700 border-green-200">{project.status}</Badge>
          </div>
          {project.cliente && <p className="text-lg text-muted-foreground">{project.cliente}</p>}
          {project.tipo_projeto && <Badge className="bg-primary text-primary-foreground">{project.tipo_projeto}</Badge>}
          {project.descricao && <p className="text-sm text-muted-foreground max-w-3xl leading-relaxed mt-1">{project.descricao}</p>}
        </div>

        {/* ─── METHODOLOGY & PROGRESS ─── */}
        {allMethodologies.length > 0 ? (
          <div className="space-y-4">
            {allMethodologies.map((pm, pmIdx) => {
              const meth = pm.methodologies;
              if (!meth) return null;
              // Get deliverables for this methodology
              const methDeliverables = deliverables.filter(d => d.methodology_id === meth.id);
              const methTasks = methDeliverables.flatMap(d => d.project_tasks || []);
              const methCompletedTasks = methTasks.filter(t => t.status === 'completed');
              const methPlusTasks = methTasks.filter(t => t.is_plus);
              const methCompletedPlus = methPlusTasks.filter(t => t.status === 'completed');
              const methCompletedDeliverables = methDeliverables.filter(d => {
                const t = d.project_tasks || [];
                return t.length > 0 && t.every(x => x.status === 'completed');
              });

              return (
                <div key={pm.id} className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <div className="rounded-xl border-2 border-primary/30 bg-card p-5">
                    <p className="text-xs text-muted-foreground uppercase tracking-wider mb-2">Methodology</p>
                    <div className="space-y-2">
                      <div className="flex items-center gap-2">
                        {meth.icon_url ? <img src={meth.icon_url} alt="" className="w-6 h-6" /> :
                          <Layers className="w-5 h-5 text-primary" />}
                        <span className="text-lg font-bold text-primary">{meth.name}</span>
                      </div>
                      {meth.description && <p className="text-sm text-muted-foreground">{meth.description}</p>}
                      {stageNames.length > 0 && (
                        <p className="text-xs text-muted-foreground">{stageNames.join(' → ')}</p>
                      )}
                    </div>
                  </div>

                  <div className="rounded-xl border border-border bg-card p-5">
                    <p className="text-xs text-muted-foreground uppercase tracking-wider mb-3">Delivery Project:</p>
                    <div className="grid grid-cols-3 gap-4">
                      <div className="text-center">
                        <p className="text-lg font-bold">{methCompletedTasks.length}/{methTasks.length}</p>
                        <p className="text-[11px] text-muted-foreground">Tasks Completed</p>
                      </div>
                      <div className="text-center">
                        <p className="text-lg font-bold">{methCompletedPlus.length}/{methPlusTasks.length}</p>
                        <p className="text-[11px] text-muted-foreground">Tasks Plus Completed</p>
                      </div>
                      <div className="text-center">
                        <p className="text-lg font-bold">{methCompletedDeliverables.length}/{methDeliverables.length}</p>
                        <p className="text-[11px] text-muted-foreground">Deliverables Completed</p>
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
                  {/* Circular progress per deliverable */}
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

                        {/* Stats side */}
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
                                    <Badge variant="outline" className="text-[10px] ml-auto">{pct}%</Badge>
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
                                        {t.map(task => (
                                          <TableRow key={task.id}>
                                            <TableCell className="text-xs font-medium">{task.name}</TableCell>
                                            <TableCell className="text-xs">{task.start_date ? new Date(task.start_date).toLocaleDateString() : '-'}</TableCell>
                                            <TableCell className="text-xs">{task.end_date ? new Date(task.end_date).toLocaleDateString() : '-'}</TableCell>
                                            <TableCell>
                                              <Badge variant="outline" className={`text-[10px] ${task.status === 'completed' ? 'bg-green-50 text-green-700' : ''}`}>
                                                {task.status || 'pending'}
                                              </Badge>
                                            </TableCell>
                                          </TableRow>
                                        ))}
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

                        {/* Project completion date */}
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
                  {project.stages.length > 0 ? (
                    <div className="space-y-3">
                      <h4 className="text-sm font-semibold text-center">Strategy Cronograma</h4>
                      
                      {/* Month headers */}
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

                      {/* Stage bars */}
                      <div className="space-y-2">
                        {project.stages.map((stage, idx) => {
                          const sStart = new Date(stage.inicio);
                          const sEnd = new Date(stage.fim_previsto);
                          const left = ((sStart.getTime() - cronoStart.getTime()) / totalCronoRange) * 100;
                          const width = Math.max(((sEnd.getTime() - sStart.getTime()) / totalCronoRange) * 100, 3);
                          return (
                            <div key={stage.id} className="flex items-center gap-3">
                              <span className="text-[11px] w-32 truncate text-muted-foreground flex-shrink-0">{stage.nome}</span>
                              <div className="flex-1 h-7 bg-muted/40 rounded relative border border-border/30">
                                {/* Month grid lines */}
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
                        })}
                      </div>

                      {/* Legend */}
                      <div className="flex items-center gap-4 mt-3 flex-wrap">
                        <span className="text-[10px] text-muted-foreground font-medium">Stages project:</span>
                        {project.stages.map((s, i) => (
                          <div key={s.id} className="flex items-center gap-1.5">
                            <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: COLORS[i % COLORS.length] }} />
                            <span className="text-[10px] text-muted-foreground">{s.nome}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <p className="text-sm text-muted-foreground text-center py-4">No stages defined.</p>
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
                      agentDocs={agentDocs} projectActions={[]} />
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
                      {deliverables.map((d, i) => (
                        <div key={d.id} className="flex items-center gap-1.5">
                          <div className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: getColor(i, d.color) }} />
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
                          <p key={t.id} className="text-xs">• {t.name}</p>
                        ))}
                      </div>
                    </div>
                    {allPlusTasks.length > 0 && (
                      <div>
                        <p className="text-[11px] text-muted-foreground">Tasks Plus</p>
                        <div className="space-y-0.5 mt-1">
                          {allPlusTasks.slice(0, 5).map(t => (
                            <p key={t.id} className="text-xs">• {t.name}</p>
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
    </div>
  );
}
