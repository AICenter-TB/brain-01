import React from "react";
import { useParams, useNavigate } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { useProjectDetails, ProjectDeliverable } from "@/hooks/useProjectDetails";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  Calendar, Users, Layers, CheckCircle2, Clock, Loader2, Eye, ArrowLeft
} from "lucide-react";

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

// ─── Read-only Deliverable Card ───
function ReadOnlyDeliverableCard({ deliverable, index }: { deliverable: ProjectDeliverable; index: number }) {
  const color = getColor(index, deliverable.color);
  const tasks = deliverable.project_tasks || [];
  const totalTasks = tasks.length;
  const completedTasks = tasks.filter(t => t.status === 'completed').length;
  const progress = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

  const statusConfig: Record<string, { bg: string; text: string; icon: React.ReactNode }> = {
    completed: { bg: 'bg-green-100 dark:bg-green-900/30', text: 'text-green-700 dark:text-green-400', icon: <CheckCircle2 className="h-3 w-3" /> },
    in_progress: { bg: 'bg-blue-100 dark:bg-blue-900/30', text: 'text-blue-700 dark:text-blue-400', icon: <Loader2 className="h-3 w-3 animate-spin" /> },
    pending: { bg: 'bg-muted', text: 'text-muted-foreground', icon: <Clock className="h-3 w-3" /> },
    validating: { bg: 'bg-amber-100 dark:bg-amber-900/30', text: 'text-amber-700 dark:text-amber-400', icon: <Eye className="h-3 w-3" /> },
  };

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
          </div>
        </div>

        {deliverable.description && (
          <p className="text-sm text-muted-foreground mt-2 ml-[52px]">{deliverable.description}</p>
        )}
      </div>

      {/* Tasks table - read only */}
      {tasks.length > 0 && (
        <div className="border-t border-border px-5 py-4 bg-muted/20">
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
              {tasks.map(task => {
                const sc = statusConfig[task.status] || statusConfig.pending;
                return (
                  <TableRow key={task.id}>
                    <TableCell className="text-xs font-medium">
                      {task.name}
                      {task.is_plus && <Badge variant="outline" className="text-[9px] ml-2 px-1 py-0 border-primary/30 text-primary">Plus</Badge>}
                    </TableCell>
                    <TableCell className="text-xs">{task.start_date ? new Date(task.start_date).toLocaleDateString('pt-BR') : '-'}</TableCell>
                    <TableCell className="text-xs">{task.end_date ? new Date(task.end_date).toLocaleDateString('pt-BR') : '-'}</TableCell>
                    <TableCell>
                      <Badge className={`text-[10px] ${sc.bg} ${sc.text} border-0 gap-1`}>
                        {sc.icon}
                        {task.status || 'pending'}
                      </Badge>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}

// ─── Main Preview Page ───
export default function ProjectPreviewClient() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { project, isLoading, error } = useProjectDetails(id!);

  if (isLoading) {
    return (
      <div className="min-h-full bg-background flex items-center justify-center">
        <p className="text-muted-foreground">Loading project preview...</p>
      </div>
    );
  }

  if (error || !project) {
    return (
      <div className="min-h-full bg-background flex items-center justify-center">
        <div className="text-center">
          <p className="text-muted-foreground">Project not found.</p>
          <Button onClick={() => navigate('/projects')} className="mt-4">Back to Projects</Button>
        </div>
      </div>
    );
  }

  // ─── Computed ───
  const allMethodologies = project.methodologies || [];
  const deliverables = project.deliverables || [];
  const allTasks = deliverables.flatMap(d => d.project_tasks || []);
  const completedTasks = allTasks.filter(t => t.status === 'completed');
  const overallProgress = allTasks.length > 0 ? Math.round((completedTasks.length / allTasks.length) * 100) : 0;

  const allEndDates = allTasks.map(t => t.end_date).filter(Boolean).map(d => new Date(d!));
  const deliveryDate = allEndDates.length > 0 ? new Date(Math.max(...allEndDates.map(d => d.getTime()))) : null;

  // Cronograma data
  const allTasksWithDates = deliverables
    .flatMap(d => (d.project_tasks || []).map(t => ({ ...t, deliverableName: d.name, deliverableColor: d.color })))
    .filter(t => t.start_date && t.end_date);
  const allCronoDates = allTasksWithDates.flatMap(t => [new Date(t.start_date!), new Date(t.end_date!)]);
  const cronoStart = allCronoDates.length > 0 ? new Date(Math.min(...allCronoDates.map(d => d.getTime()))) : new Date();
  const cronoEnd = allCronoDates.length > 0 ? new Date(Math.max(...allCronoDates.map(d => d.getTime()))) : new Date();
  const totalCronoRange = cronoEnd.getTime() - cronoStart.getTime() || 1;
  const hasCronoData = allTasksWithDates.length > 0;

  const months: { label: string; start: Date; end: Date }[] = [];
  if (allCronoDates.length > 0) {
    const cur = new Date(cronoStart.getFullYear(), cronoStart.getMonth(), 1);
    const endMonth = new Date(cronoEnd.getFullYear(), cronoEnd.getMonth() + 1, 0);
    while (cur <= endMonth) {
      months.push({
        label: cur.toLocaleDateString('en-US', { month: 'short' }),
        start: new Date(cur),
        end: new Date(cur.getFullYear(), cur.getMonth() + 1, 0)
      });
      cur.setMonth(cur.getMonth() + 1);
    }
  }

  return (
    <div className="min-h-full bg-muted/30 w-full">
      <main className="w-full max-w-5xl mx-auto px-4 py-8 space-y-6">

        {/* Back button */}
        <Button variant="ghost" size="sm" onClick={() => navigate(-1)} className="gap-2 text-muted-foreground">
          <ArrowLeft className="h-4 w-4" /> Back
        </Button>

        {/* ─── HEADER ─── */}
        <div className="rounded-xl border border-border bg-card p-6 space-y-4">
          <div className="flex items-center justify-between gap-4 flex-wrap">
            <div className="space-y-1">
              <div className="flex items-center gap-3">
                <h1 className="text-2xl font-bold text-foreground">{project.nome}</h1>
                <Badge className="bg-green-100 text-green-700 border-green-200 text-xs">{project.status}</Badge>
              </div>
              {project.cliente && <p className="text-sm text-muted-foreground">{project.cliente}</p>}
              {project.tipo_projeto && <Badge variant="secondary" className="text-[10px]">{project.tipo_projeto}</Badge>}
            </div>
            <div className="flex items-center gap-4">
              <div className="text-right">
                <p className="text-2xl font-bold text-primary">{overallProgress}%</p>
                <p className="text-[10px] text-muted-foreground uppercase tracking-wider">Progress</p>
              </div>
              <Progress value={overallProgress} className="h-3 w-32" />
            </div>
          </div>

          {project.descricao && (
            <p className="text-sm text-muted-foreground leading-relaxed">{project.descricao}</p>
          )}

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-2 border-t border-border">
            {allMethodologies.length > 0 && (
              <div>
                <p className="text-[10px] text-muted-foreground uppercase tracking-wider">Methodology</p>
                <div className="space-y-0.5 mt-1">
                  {allMethodologies.map(pm => (
                    <div key={pm.id} className="flex items-center gap-1.5">
                      <Layers className="h-3.5 w-3.5 text-primary" />
                      <span className="text-xs font-medium">{pm.methodologies?.name}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
            <div>
              <p className="text-[10px] text-muted-foreground uppercase tracking-wider">Deliverables</p>
              <p className="text-lg font-bold mt-1">{deliverables.length}</p>
            </div>
            <div>
              <p className="text-[10px] text-muted-foreground uppercase tracking-wider">Tasks</p>
              <p className="text-lg font-bold mt-1">{completedTasks.length}/{allTasks.length}</p>
            </div>
            {deliveryDate && (
              <div>
                <p className="text-[10px] text-muted-foreground uppercase tracking-wider flex items-center gap-1"><Calendar className="h-3 w-3" /> Delivery Date</p>
                <p className="text-sm font-medium mt-1">{deliveryDate.toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' })}</p>
              </div>
            )}
          </div>
        </div>

        {/* ─── PROGRESS PER DELIVERABLE ─── */}
        {deliverables.length > 0 && (
          <div className="rounded-xl border border-border bg-card p-6">
            <h3 className="font-semibold text-lg mb-4">Project Overview</h3>
            <div className="flex items-start gap-6 flex-wrap">
              {deliverables.map((d, i) => {
                const t = d.project_tasks || [];
                const comp = t.filter(x => x.status === 'completed').length;
                const pct = t.length > 0 ? Math.round((comp / t.length) * 100) : 0;
                return (
                  <CircularProgress key={d.id} value={pct}
                    color={getColor(i, d.color)} label={d.name} />
                );
              })}
            </div>
          </div>
        )}

        {/* ─── CRONOGRAMA ─── */}
        {hasCronoData && (
          <div className="rounded-xl border border-border bg-card p-6">
            <h3 className="font-semibold text-lg mb-4">Timeline</h3>
            <div className="space-y-3">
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
                {allTasksWithDates.map((task, idx) => {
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
                })}
              </div>
              <div className="flex items-center gap-4 mt-3 flex-wrap">
                <span className="text-[10px] text-muted-foreground font-medium">Deliverables:</span>
                {deliverables.filter(d => (d.project_tasks || []).some(t => t.start_date && t.end_date)).map((d, i) => (
                  <div key={d.id} className="flex items-center gap-1.5">
                    <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: d.color || COLORS[i % COLORS.length] }} />
                    <span className="text-[10px] text-muted-foreground">{d.name}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ─── DELIVERABLES READ-ONLY ─── */}
        {deliverables.length > 0 && (
          <div className="space-y-4">
            <h3 className="font-semibold text-lg">Deliverables & Tasks</h3>
            {deliverables.map((d, i) => (
              <ReadOnlyDeliverableCard key={d.id} deliverable={d} index={i} />
            ))}
          </div>
        )}

        {/* ─── TEAM ─── */}
        {project.team_members.length > 0 && (
          <div className="rounded-xl border border-border bg-card p-6">
            <div className="flex items-center gap-2 mb-4">
              <Users className="h-5 w-5 text-primary" />
              <h3 className="font-semibold text-lg">Allocated Team</h3>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
              {project.team_members.map((m) => (
                <div key={m.id} className="flex items-center gap-3 p-3 rounded-lg border border-border bg-muted/20">
                  <Avatar className="h-10 w-10">
                    <AvatarImage src={m.foto_perfil || undefined} alt={m.nome} />
                    <AvatarFallback className="text-xs bg-primary/10 text-primary">
                      {m.nome?.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                  <div className="min-w-0">
                    <p className="text-sm font-medium truncate">{m.nome}</p>
                    <p className="text-[10px] text-muted-foreground truncate">{m.papel || m.cargo}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Footer */}
        <div className="text-center text-[10px] text-muted-foreground py-4">
          Powered by Brain — Project Management Platform
        </div>
      </main>
    </div>
  );
}
