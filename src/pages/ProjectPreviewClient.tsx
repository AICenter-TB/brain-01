import React, { useMemo } from "react";
import { useParams } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useProjectDetails, ProjectDeliverable } from "@/hooks/useProjectDetails";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ThemeProvider, useTheme } from "next-themes";
import {
  Calendar, Users, Layers, CheckCircle2, Clock, Loader2, Eye, Sun, Moon,
  TrendingUp, Target, ListChecks, AlertCircle
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { SecureAuthProvider } from "@/hooks/useSecureAuth";
import { Toaster } from "@/components/ui/sonner";
import brainLogoDark from "@/assets/brain-logo-dark.png";
import brainLogoLight from "@/assets/brain-logo.png";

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
  const strokeWidth = 6;
  const r = (size - strokeWidth) / 2;
  const circ = 2 * Math.PI * r;
  const offset = circ - (value / 100) * circ;
  return (
    <div className="flex flex-col items-center gap-2">
      <div className="relative" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90">
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="hsl(var(--muted))" strokeWidth={strokeWidth} />
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={strokeWidth}
            strokeDasharray={circ} strokeDashoffset={offset} strokeLinecap="round" className="transition-all duration-700" />
        </svg>
        <span className="absolute inset-0 flex items-center justify-center text-sm font-bold text-foreground">
          {value}%
        </span>
      </div>
      {label && <p className="text-[11px] text-muted-foreground text-center max-w-[90px] leading-tight font-medium">{label}</p>}
    </div>
  );
}

// ─── Status config ───
const statusConfig: Record<string, { bg: string; text: string; icon: React.ReactNode }> = {
  completed: { bg: 'bg-green-100 dark:bg-green-900/30', text: 'text-green-700 dark:text-green-400', icon: <CheckCircle2 className="h-3 w-3" /> },
  in_progress: { bg: 'bg-blue-100 dark:bg-blue-900/30', text: 'text-blue-700 dark:text-blue-400', icon: <Loader2 className="h-3 w-3 animate-spin" /> },
  not_started: { bg: 'bg-muted', text: 'text-muted-foreground', icon: <Clock className="h-3 w-3" /> },
  delayed: { bg: 'bg-amber-100 dark:bg-amber-900/30', text: 'text-amber-700 dark:text-amber-400', icon: <Clock className="h-3 w-3" /> },
  blocked: { bg: 'bg-red-100 dark:bg-red-900/30', text: 'text-red-700 dark:text-red-400', icon: <AlertCircle className="h-3 w-3" /> },
};

const PROJECT_STATUS_MAP: Record<string, { label: string; className: string }> = {
  draft: { label: "Draft", className: "bg-muted text-muted-foreground" },
  active: { label: "Active", className: "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400" },
  in_progress: { label: "In Progress", className: "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400" },
  completed: { label: "Completed", className: "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400" },
  cancelled: { label: "Cancelled", className: "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400" },
};

// ─── Read-only Deliverable Card ───
function ReadOnlyDeliverableCard({ deliverable, index }: { deliverable: ProjectDeliverable; index: number }) {
  const color = getColor(index, deliverable.color);
  const tasks = deliverable.project_tasks || [];
  const totalTasks = tasks.length;
  const completedTasks = tasks.filter(t => t.status === 'completed').length;
  const progress = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

  return (
    <div className="rounded-xl border border-border bg-card shadow-sm overflow-hidden transition-shadow hover:shadow-md"
      style={{ borderLeftWidth: 4, borderLeftColor: color }}>
      <div className="p-4 sm:p-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <div className="w-10 h-10 rounded-lg flex items-center justify-center flex-shrink-0"
              style={{ backgroundColor: `${color}15` }}>
              {deliverable.icon_url ? (
                <img src={deliverable.icon_url} alt="" className="w-6 h-6" />
              ) : (
                <Layers className="w-5 h-5" style={{ color }} />
              )}
            </div>
            <div className="min-w-0">
              <h4 className="font-semibold text-foreground">{deliverable.name}</h4>
              {deliverable.description && (
                <p className="text-xs text-muted-foreground line-clamp-1 mt-0.5">{deliverable.description}</p>
              )}
            </div>
          </div>
          <div className="flex items-center gap-3 flex-shrink-0">
            <div className="text-right">
              <span className="text-lg font-bold" style={{ color }}>{progress}%</span>
              <p className="text-[10px] text-muted-foreground">{completedTasks}/{totalTasks} tasks</p>
            </div>
            <div className="w-20">
              <Progress value={progress} className="h-2" />
            </div>
          </div>
        </div>
      </div>

      {tasks.length > 0 && (
        <div className="border-t border-border px-3 sm:px-5 py-3 bg-muted/20 overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="text-xs">Task</TableHead>
                <TableHead className="text-xs hidden sm:table-cell">Start</TableHead>
                <TableHead className="text-xs hidden sm:table-cell">End</TableHead>
                <TableHead className="text-xs text-right">Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {tasks.map(task => {
                const sc = statusConfig[task.status] || statusConfig.not_started;
                return (
                  <TableRow key={task.id}>
                    <TableCell className="text-xs font-medium">
                      {task.name}
                      {task.is_plus && <Badge variant="outline" className="text-[9px] ml-2 px-1 py-0 border-primary/30 text-primary">Plus</Badge>}
                    </TableCell>
                    <TableCell className="text-xs hidden sm:table-cell">{task.start_date ? new Date(task.start_date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '—'}</TableCell>
                    <TableCell className="text-xs hidden sm:table-cell">{task.end_date ? new Date(task.end_date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '—'}</TableCell>
                    <TableCell className="text-right">
                      <Badge className={`text-[10px] ${sc.bg} ${sc.text} border-0 gap-1`}>
                        {sc.icon}
                        {task.status === 'not_started' ? 'Not Started' : task.status || 'not_started'}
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

// ─── Theme Toggle ───
function ThemeToggle() {
  const { theme, setTheme } = useTheme();
  return (
    <Button variant="ghost" size="icon" className="h-9 w-9 rounded-full"
      onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>
      <Sun className="h-4 w-4 rotate-0 scale-100 transition-all dark:-rotate-90 dark:scale-0" />
      <Moon className="absolute h-4 w-4 rotate-90 scale-0 transition-all dark:rotate-0 dark:scale-100" />
    </Button>
  );
}

// ─── Main Preview Content ───
function PreviewContent() {
  const { id } = useParams<{ id: string }>();
  const { project, isLoading, error } = useProjectDetails(id!);
  const { resolvedTheme } = useTheme();

  const computed = useMemo(() => {
    if (!project) return null;
    const deliverables = project.deliverables || [];
    const allTasks = deliverables.flatMap(d => d.project_tasks || []);
    const completedTasks = allTasks.filter(t => t.status === 'completed');
    const inProgressTasks = allTasks.filter(t => t.status === 'in_progress');
    const overallProgress = allTasks.length > 0 ? Math.round((completedTasks.length / allTasks.length) * 100) : 0;
    const allEndDates = allTasks.map(t => t.end_date).filter(Boolean).map(d => new Date(d!));
    const deliveryDate = allEndDates.length > 0 ? new Date(Math.max(...allEndDates.map(d => d.getTime()))) : null;

    // Timeline
    const allTasksWithDates = deliverables
      .flatMap(d => (d.project_tasks || []).map(t => ({ ...t, deliverableName: d.name, deliverableColor: d.color })))
      .filter(t => t.start_date && t.end_date);
    const allCronoDates = allTasksWithDates.flatMap(t => [new Date(t.start_date!), new Date(t.end_date!)]);
    const cronoStart = allCronoDates.length > 0 ? new Date(Math.min(...allCronoDates.map(d => d.getTime()))) : new Date();
    const cronoEnd = allCronoDates.length > 0 ? new Date(Math.max(...allCronoDates.map(d => d.getTime()))) : new Date();
    const totalCronoRange = cronoEnd.getTime() - cronoStart.getTime() || 1;
    const months: { label: string; start: Date; end: Date }[] = [];
    if (allCronoDates.length > 0) {
      const cur = new Date(cronoStart.getFullYear(), cronoStart.getMonth(), 1);
      const endMonth = new Date(cronoEnd.getFullYear(), cronoEnd.getMonth() + 1, 0);
      while (cur <= endMonth) {
        months.push({ label: cur.toLocaleDateString('en-US', { month: 'short' }), start: new Date(cur), end: new Date(cur.getFullYear(), cur.getMonth() + 1, 0) });
        cur.setMonth(cur.getMonth() + 1);
      }
    }

    return {
      deliverables, allTasks, completedTasks, inProgressTasks, overallProgress, deliveryDate,
      allTasksWithDates, cronoStart, totalCronoRange, months, hasCronoData: allTasksWithDates.length > 0,
    };
  }, [project]);

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
          <p className="text-muted-foreground text-sm">Loading project...</p>
        </div>
      </div>
    );
  }

  if (error || !project || !computed) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-center space-y-2">
          <p className="text-lg font-semibold text-foreground">Project not found</p>
          <p className="text-sm text-muted-foreground">This link may be invalid or expired.</p>
        </div>
      </div>
    );
  }

  const { deliverables, allTasks, completedTasks, inProgressTasks, overallProgress, deliveryDate,
    allTasksWithDates, cronoStart, totalCronoRange, months, hasCronoData } = computed;
  const allMethodologies = project.methodologies || [];
  const logoSrc = resolvedTheme === 'dark' ? brainLogoDark : brainLogoLight;
  const statusInfo = PROJECT_STATUS_MAP[project.status] || PROJECT_STATUS_MAP.active;

  return (
    <div className="min-h-screen bg-muted/30">
      {/* ─── HEADER BAR ─── */}
      <header className="sticky top-0 z-50 w-full border-b border-border bg-background/80 backdrop-blur-xl">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between">
          <img src={logoSrc} alt="Brain" className="h-7" />
          <div className="flex items-center gap-2">
            <Badge className={`${statusInfo.className} border-0 text-[10px]`}>{statusInfo.label}</Badge>
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="w-full max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">

        {/* ─── HERO SECTION ─── */}
        <div className="rounded-2xl border border-border bg-card shadow-sm overflow-hidden">
          {/* Top accent */}
          <div className="h-1.5 bg-gradient-to-r from-primary via-primary/70 to-accent" />
          
          <div className="p-6 sm:p-8 space-y-6">
            {/* Title row */}
            <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
              <div className="space-y-1.5 min-w-0 flex-1">
                <h1 className="text-2xl sm:text-3xl font-bold text-foreground tracking-tight">{project.nome}</h1>
                {project.cliente && <p className="text-sm text-muted-foreground font-medium">{project.cliente}</p>}
                {project.descricao && (
                  <p className="text-sm text-muted-foreground leading-relaxed max-w-2xl mt-2">{project.descricao}</p>
                )}
              </div>
              <div className="flex flex-col items-end gap-1 shrink-0">
                <span className="text-4xl font-bold text-primary">{overallProgress}%</span>
                <span className="text-[10px] text-muted-foreground uppercase tracking-wider font-medium">Overall Progress</span>
                <Progress value={overallProgress} className="h-2.5 w-32 mt-1" />
              </div>
            </div>

            {/* Info grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-4 border-t border-border">
              {allMethodologies.length > 0 && (
                <div className="rounded-xl bg-muted/40 p-3">
                  <p className="text-[10px] text-muted-foreground uppercase tracking-wider mb-1.5">Methodology</p>
                  {allMethodologies.map(pm => (
                    <div key={pm.id} className="flex items-center gap-1.5">
                      <Layers className="h-3.5 w-3.5 text-primary" />
                      <span className="text-xs font-semibold">{pm.methodologies?.name}</span>
                    </div>
                  ))}
                </div>
              )}
              <div className="rounded-xl bg-muted/40 p-3">
                <p className="text-[10px] text-muted-foreground uppercase tracking-wider mb-1.5">Tasks</p>
                <div className="flex items-baseline gap-1">
                  <span className="text-xl font-bold">{completedTasks.length}</span>
                  <span className="text-sm text-muted-foreground">/ {allTasks.length}</span>
                </div>
                <p className="text-[10px] text-muted-foreground mt-0.5">{inProgressTasks.length} in progress</p>
              </div>
              <div className="rounded-xl bg-muted/40 p-3">
                <p className="text-[10px] text-muted-foreground uppercase tracking-wider mb-1.5">Deliverables</p>
                <div className="flex items-baseline gap-1">
                  <span className="text-xl font-bold">{deliverables.filter(d => d.status === 'completed').length}</span>
                  <span className="text-sm text-muted-foreground">/ {deliverables.length}</span>
                </div>
              </div>
              {deliveryDate && (
                <div className="rounded-xl bg-muted/40 p-3">
                  <p className="text-[10px] text-muted-foreground uppercase tracking-wider mb-1.5 flex items-center gap-1">
                    <Calendar className="h-3 w-3" /> Delivery
                  </p>
                  <p className="text-sm font-semibold">
                    {deliveryDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* ─── OVERVIEW CIRCLES ─── */}
        {deliverables.length > 0 && (
          <div className="rounded-2xl border border-border bg-card shadow-sm overflow-hidden">
            <div className="px-6 py-4 border-b border-border bg-muted/30">
              <h3 className="font-bold text-lg flex items-center gap-2">
                <TrendingUp className="h-5 w-5 text-primary" />
                Progress Overview
              </h3>
              <p className="text-sm text-muted-foreground">Deliverable completion tracking</p>
            </div>
            <div className="p-6">
              <div className="flex flex-wrap items-start justify-center gap-6 sm:gap-8">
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

              {/* Breakdown bars */}
              <div className="mt-6 pt-4 border-t border-border space-y-2.5">
                {deliverables.map((d, i) => {
                  const t = d.project_tasks || [];
                  const comp = t.filter(x => x.status === 'completed').length;
                  const pct = t.length > 0 ? Math.round((comp / t.length) * 100) : 0;
                  const color = getColor(i, d.color);
                  return (
                    <div key={d.id} className="flex items-center gap-3">
                      <div className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: color }} />
                      <span className="text-xs font-medium min-w-[120px] truncate">{d.name}</span>
                      <div className="flex-1">
                        <div className="h-2.5 w-full bg-muted rounded-full overflow-hidden">
                          <div className="h-full rounded-full transition-all duration-700" style={{ width: `${pct}%`, backgroundColor: color }} />
                        </div>
                      </div>
                      <span className="text-xs font-semibold text-muted-foreground w-14 text-right">{comp}/{t.length}</span>
                      <Badge variant="outline" className="text-[10px] w-12 justify-center">{pct}%</Badge>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* ─── TIMELINE ─── */}
        {hasCronoData && (
          <div className="rounded-2xl border border-border bg-card shadow-sm overflow-hidden">
            <div className="px-6 py-4 border-b border-border bg-muted/30">
              <h3 className="font-bold text-lg flex items-center gap-2">
                <Calendar className="h-5 w-5 text-primary" />
                Timeline
              </h3>
              <p className="text-sm text-muted-foreground">Project schedule and task distribution</p>
            </div>
            <div className="p-5 sm:p-6">
              <div className="space-y-3 overflow-x-auto">
                {months.length > 0 && (
                  <div className="flex ml-28 sm:ml-36 min-w-[500px]">
                    {months.map((m, i) => {
                      const w = ((m.end.getTime() - m.start.getTime()) / totalCronoRange) * 100;
                      return (
                        <div key={i} className="text-center text-[10px] text-muted-foreground font-medium border-l border-border/60"
                          style={{ width: `${Math.max(w, 2)}%` }}>
                          {m.label}
                        </div>
                      );
                    })}
                  </div>
                )}
                <div className="space-y-2 min-w-[500px]">
                  {allTasksWithDates.map((task, idx) => {
                    const sStart = new Date(task.start_date!);
                    const sEnd = new Date(task.end_date!);
                    const left = ((sStart.getTime() - cronoStart.getTime()) / totalCronoRange) * 100;
                    const width = Math.max(((sEnd.getTime() - sStart.getTime()) / totalCronoRange) * 100, 3);
                    return (
                      <div key={task.id} className="flex items-center gap-3">
                        <span className="text-[11px] w-28 sm:w-36 truncate text-muted-foreground flex-shrink-0">{task.name}</span>
                        <div className="flex-1 h-7 bg-muted/40 rounded-md relative border border-border/30">
                          {months.map((m, mi) => {
                            const mLeft = ((m.start.getTime() - cronoStart.getTime()) / totalCronoRange) * 100;
                            return <div key={mi} className="absolute top-0 bottom-0 border-l border-border/40" style={{ left: `${mLeft}%` }} />;
                          })}
                          <div className="absolute h-full rounded-md flex items-center justify-center overflow-hidden shadow-sm" style={{
                            left: `${left}%`, width: `${width}%`,
                            backgroundColor: task.deliverableColor || COLORS[idx % COLORS.length]
                          }}>
                            <span className="text-[8px] text-white font-medium whitespace-nowrap drop-shadow-sm px-1">
                              {sStart.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} — {sEnd.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
                {/* Legend */}
                <div className="flex items-center gap-4 mt-4 pt-3 border-t border-border flex-wrap">
                  {deliverables.filter(d => (d.project_tasks || []).some(t => t.start_date && t.end_date)).map((d, i) => (
                    <div key={d.id} className="flex items-center gap-1.5">
                      <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: d.color || COLORS[i % COLORS.length] }} />
                      <span className="text-[10px] text-muted-foreground font-medium">{d.name}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ─── DELIVERABLES ─── */}
        {deliverables.length > 0 && (
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <ListChecks className="h-5 w-5 text-primary" />
              <h3 className="font-bold text-lg">Deliverables & Tasks</h3>
              <Badge variant="secondary" className="text-[10px]">{deliverables.length} deliverables</Badge>
            </div>
            {deliverables.map((d, i) => (
              <ReadOnlyDeliverableCard key={d.id} deliverable={d} index={i} />
            ))}
          </div>
        )}

        {/* ─── TEAM ─── */}
        {project.team_members.length > 0 && (
          <div className="rounded-2xl border border-border bg-card shadow-sm overflow-hidden">
            <div className="px-6 py-4 border-b border-border bg-muted/30">
              <div className="flex items-center gap-2">
                <Users className="h-5 w-5 text-primary" />
                <h3 className="font-bold text-lg">Allocated Team</h3>
                <Badge variant="secondary" className="text-[10px]">{project.team_members.length} members</Badge>
              </div>
            </div>
            <div className="p-5 sm:p-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
                {project.team_members.map((m) => (
                  <div key={m.id} className="flex items-center gap-3 p-3 rounded-xl border border-border bg-muted/20 hover:bg-muted/40 transition-colors">
                    <Avatar className="h-10 w-10">
                      <AvatarImage src={m.foto_perfil || undefined} alt={m.nome} />
                      <AvatarFallback className="text-xs bg-primary/10 text-primary font-semibold">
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
          </div>
        )}

        {/* ─── FOOTER ─── */}
        <footer className="text-center py-8 mt-4">
          <div className="flex items-center justify-center gap-2">
            <img src={logoSrc} alt="Brain" className="h-5 opacity-40" />
            <span className="text-[11px] text-muted-foreground">Powered by Brain — Project Management Platform</span>
          </div>
        </footer>
      </main>
      <Toaster />
    </div>
  );
}

// ─── Wrapper (standalone page, no auth required) ───
const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false } }
});

export default function ProjectPreviewClient() {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
        <SecureAuthProvider>
          <PreviewContent />
        </SecureAuthProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}
