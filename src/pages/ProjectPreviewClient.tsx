import React, { useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useProjectDetails, ProjectDeliverable, ProjectTask } from "@/hooks/useProjectDetails";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ThemeProvider, useTheme } from "next-themes";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import {
  Calendar, Users, Layers, CheckCircle2, Clock, Loader2, Sun, Moon,
  TrendingUp, Target, ListChecks, AlertCircle, ChevronDown, ChevronUp,
  Briefcase, Compass, Flag, MessageCircle, Mail, BarChart3
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { SecureAuthProvider } from "@/hooks/useSecureAuth";
import { Toaster } from "@/components/ui/sonner";
import brainLogoDark from "@/assets/brain-logo-dark.png";
import brainLogoLight from "@/assets/brain-logo.png";

// ─── Color palette ───
const COLORS = [
  '#7c3aed', '#2563eb', '#059669', '#d97706', '#dc2626',
  '#0891b2', '#c026d3', '#4f46e5', '#ea580c', '#16a34a',
  '#6d28d9', '#0284c7', '#b91c1c', '#ca8a04', '#9333ea',
];
function getColor(i: number, c?: string | null) { return c || COLORS[i % COLORS.length]; }

const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function fmtDate(d: Date) {
  return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`;
}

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
const statusConfig: Record<string, { bg: string; text: string; icon: React.ReactNode; label: string }> = {
  completed: { bg: 'bg-green-100 dark:bg-green-900/30', text: 'text-green-700 dark:text-green-400', icon: <CheckCircle2 className="h-3 w-3" />, label: 'Completed' },
  in_progress: { bg: 'bg-blue-100 dark:bg-blue-900/30', text: 'text-blue-700 dark:text-blue-400', icon: <Loader2 className="h-3 w-3 animate-spin" />, label: 'In Progress' },
  not_started: { bg: 'bg-muted', text: 'text-muted-foreground', icon: <Clock className="h-3 w-3" />, label: 'Not Started' },
  delayed: { bg: 'bg-amber-100 dark:bg-amber-900/30', text: 'text-amber-700 dark:text-amber-400', icon: <Clock className="h-3 w-3" />, label: 'Delayed' },
  blocked: { bg: 'bg-red-100 dark:bg-red-900/30', text: 'text-red-700 dark:text-red-400', icon: <AlertCircle className="h-3 w-3" />, label: 'Blocked' },
};

const PROJECT_STATUS_MAP: Record<string, { label: string; className: string }> = {
  draft: { label: "Draft", className: "bg-muted text-muted-foreground" },
  active: { label: "Active", className: "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400" },
  in_progress: { label: "In Progress", className: "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400" },
  completed: { label: "Completed", className: "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400" },
  cancelled: { label: "Cancelled", className: "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400" },
};

// ─── Bin-packing for Gantt ───
function packIntoRows(bars: { left: number; right: number; index: number }[]): number[] {
  const rowEnds: number[] = [];
  const assignment = new Array(bars.length).fill(0);
  const sorted = [...bars].sort((a, b) => a.left - b.left);
  for (const bar of sorted) {
    let placed = false;
    for (let r = 0; r < rowEnds.length; r++) {
      if (bar.left >= rowEnds[r] + 1) {
        rowEnds[r] = bar.right;
        assignment[bar.index] = r;
        placed = true;
        break;
      }
    }
    if (!placed) {
      assignment[bar.index] = rowEnds.length;
      rowEnds.push(bar.right);
    }
  }
  return assignment;
}

// ─── Gantt Chart with Avatars ───
interface GanttTimelineProps {
  deliverables: ProjectDeliverable[];
  teamMembers: Array<{ id: string; nome: string; email: string; cargo: string; papel: string; foto_perfil?: string | null }>;
}

function GanttTimeline({ deliverables, teamMembers }: GanttTimelineProps) {
  const teamMap = useMemo(() => {
    const map = new Map<string, typeof teamMembers[0]>();
    teamMembers.forEach(m => {
      map.set(m.email, m);
    });
    return map;
  }, [teamMembers]);

  const deliverableColorMap = useMemo(() => {
    const map: Record<string, string> = {};
    const used = new Set<string>();
    deliverables.forEach((d, i) => {
      if (d.color && !used.has(d.color)) {
        map[d.id] = d.color;
        used.add(d.color);
      } else {
        const avail = COLORS.find(c => !used.has(c));
        const color = avail || COLORS[i % COLORS.length];
        map[d.id] = color;
        used.add(color);
      }
    });
    return map;
  }, [deliverables]);

  const { months, bars, rowAssignments, totalRows, deliverableDateRanges } = useMemo(() => {
    const allDates: number[] = [];
    deliverables.forEach(d => {
      (d.project_tasks || []).forEach(t => {
        if (t.start_date) allDates.push(new Date(t.start_date).getTime());
        if (t.end_date) allDates.push(new Date(t.end_date).getTime());
      });
    });
    if (allDates.length < 2) return { months: [], bars: [], rowAssignments: [], totalRows: 0, deliverableDateRanges: [] };

    const padded = 7 * 24 * 60 * 60 * 1000;
    const sMs = Math.min(...allDates) - padded;
    const eMs = Math.max(...allDates) + padded;
    const tMs = eMs - sMs;

    const sDate = new Date(sMs);
    const eDate = new Date(eMs);
    const monthList: { label: string; left: number; width: number }[] = [];
    const cursor = new Date(sDate.getFullYear(), sDate.getMonth(), 1);
    while (cursor.getTime() <= eDate.getTime()) {
      const nextMonth = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1);
      const mStart = Math.max(cursor.getTime(), sMs);
      const mEnd = Math.min(nextMonth.getTime(), eMs);
      const left = ((mStart - sMs) / tMs) * 100;
      const width = ((mEnd - mStart) / tMs) * 100;
      if (width > 0) monthList.push({ label: MONTH_NAMES[cursor.getMonth()], left, width });
      cursor.setMonth(cursor.getMonth() + 1);
    }

    const barList: {
      taskId: string; label: string; left: number; width: number; right: number;
      color: string; assigneeId: string | null; index: number;
      startDate: Date; endDate: Date; deliverableName: string;
    }[] = [];
    let idx = 0;
    deliverables.forEach(d => {
      const dTasks = (d.project_tasks || []).filter(t => t.start_date && t.end_date)
        .sort((a, b) => new Date(a.start_date!).getTime() - new Date(b.start_date!).getTime());
      const barColor = deliverableColorMap[d.id] || COLORS[0];
      dTasks.forEach(t => {
        const tStart = new Date(t.start_date!).getTime();
        const tEnd = new Date(t.end_date!).getTime();
        const left = ((tStart - sMs) / tMs) * 100;
        const width = Math.max(((tEnd - tStart) / tMs) * 100, 2);
        barList.push({
          taskId: t.id, label: t.name, left, width, right: left + width,
          color: barColor, assigneeId: t.assignee_id || null, index: idx,
          startDate: new Date(tStart), endDate: new Date(tEnd), deliverableName: d.name,
        });
        idx++;
      });
    });

    const assignments = packIntoRows(barList.map(b => ({ left: b.left, right: b.right, index: b.index })));
    const maxRow = assignments.length > 0 ? Math.max(...assignments) + 1 : 0;

    const delRanges = deliverables.map(d => {
      const dTasks = (d.project_tasks || []).filter(t => t.start_date && t.end_date);
      if (dTasks.length === 0) return null;
      const starts = dTasks.map(t => new Date(t.start_date!).getTime());
      const ends = dTasks.map(t => new Date(t.end_date!).getTime());
      return { deliverable: d, start: new Date(Math.min(...starts)), end: new Date(Math.max(...ends)), taskCount: dTasks.length };
    }).filter(Boolean) as { deliverable: ProjectDeliverable; start: Date; end: Date; taskCount: number }[];

    return { months: monthList, bars: barList, rowAssignments: assignments, totalRows: maxRow, deliverableDateRanges: delRanges };
  }, [deliverables, deliverableColorMap]);

  if (bars.length === 0) return null;

  const ROW_HEIGHT = 42;
  const chartHeight = totalRows * ROW_HEIGHT;

  // Find assignee profile by assignee_id (match via team email lookup)
  const findAssignee = (assigneeId: string | null) => {
    if (!assigneeId) return null;
    // assignee_id could be email or user uuid; try both
    const byEmail = teamMap.get(assigneeId);
    if (byEmail) return byEmail;
    // Check team members by matching id field (which is usually the project_team_member id, not user id)
    // We'll do a best-effort match
    return teamMembers.find(m => m.id === assigneeId) || null;
  };

  return (
    <div className="space-y-0">
      {/* Month header */}
      <div className="relative flex border-b border-border/60 bg-muted/40 h-9 rounded-t-xl overflow-hidden">
        {months.map((m, i) => (
          <div key={i}
            className="flex items-center justify-center font-semibold text-muted-foreground border-r border-border/50 last:border-r-0 text-xs"
            style={{ position: "absolute", left: `${m.left}%`, width: `${m.width}%` }}>
            {m.label}
          </div>
        ))}
      </div>

      {/* Chart area */}
      <div className="relative bg-background/50 rounded-b-xl" style={{ height: `${chartHeight + 14}px` }}>
        {months.map((m, i) => (
          <div key={`grid-${i}`} className="absolute top-0 bottom-0 border-l border-border/40"
            style={{ left: `${m.left}%` }} />
        ))}

        {/* Today marker */}
        {(() => {
          const allDates: number[] = [];
          deliverables.forEach(d => (d.project_tasks || []).forEach(t => {
            if (t.start_date) allDates.push(new Date(t.start_date).getTime());
            if (t.end_date) allDates.push(new Date(t.end_date).getTime());
          }));
          if (allDates.length < 2) return null;
          const padded = 7 * 24 * 60 * 60 * 1000;
          const sMs = Math.min(...allDates) - padded;
          const eMs = Math.max(...allDates) + padded;
          const tMs = eMs - sMs;
          const todayLeft = ((Date.now() - sMs) / tMs) * 100;
          if (todayLeft < 0 || todayLeft > 100) return null;
          return (
            <div className="absolute top-0 bottom-0 w-[2px] bg-destructive/60 z-10"
              style={{ left: `${todayLeft}%` }}>
              <div className="absolute -top-1 -left-[7px] w-4 h-4 rounded-full bg-destructive/80 border-2 border-background" />
            </div>
          );
        })()}

        {/* Bars */}
        {bars.map((bar) => {
          const row = rowAssignments[bar.index];
          const top = row * ROW_HEIGHT + 7;
          const barH = 30;
          const assignee = findAssignee(bar.assigneeId);

          return (
            <TooltipProvider key={bar.taskId}>
              <Tooltip>
                <TooltipTrigger asChild>
                  <div
                    className="absolute flex items-center overflow-visible group cursor-default"
                    style={{ left: `${bar.left}%`, width: `${bar.width}%`, top: `${top}px`, height: `${barH}px` }}
                  >
                    <div className="flex-1 h-full rounded-md flex items-center px-1.5 overflow-hidden shadow-sm transition-shadow group-hover:shadow-md"
                      style={{ backgroundColor: bar.color }}>
                      <span className="text-white font-semibold truncate whitespace-nowrap leading-none drop-shadow-sm text-[10px]">
                        {bar.label}
                      </span>
                      <span className="ml-auto text-white/80 text-[8px] font-medium whitespace-nowrap drop-shadow-sm pl-1">
                        {fmtDate(bar.startDate)} – {fmtDate(bar.endDate)}
                      </span>
                    </div>
                    {/* Avatar on bar */}
                    {assignee && (
                      <Avatar className="h-6 w-6 -ml-1 border-2 border-background shadow-sm shrink-0">
                        <AvatarImage src={assignee.foto_perfil || undefined} alt={assignee.nome} />
                        <AvatarFallback className="text-[8px] bg-primary/10 text-primary font-bold">
                          {assignee.nome?.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase()}
                        </AvatarFallback>
                      </Avatar>
                    )}
                  </div>
                </TooltipTrigger>
                <TooltipContent side="top" className="max-w-xs">
                  <p className="font-semibold text-sm">{bar.label}</p>
                  <p className="text-xs text-muted-foreground">{bar.deliverableName}</p>
                  <p className="text-xs">{fmtDate(bar.startDate)} → {fmtDate(bar.endDate)}</p>
                  {assignee && <p className="text-xs text-muted-foreground mt-1">Assigned to: {assignee.nome}</p>}
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          );
        })}
      </div>

      {/* Legend */}
      <div className="border-t border-border pt-3 mt-1">
        <div className="flex flex-wrap gap-x-5 gap-y-2">
          {deliverableDateRanges.map((item) => {
            const dotColor = deliverableColorMap[item.deliverable.id] || COLORS[0];
            return (
              <div key={item.deliverable.id} className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                <div className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: dotColor }} />
                <span className="font-medium text-foreground">{item.deliverable.name}</span>
                <span>{fmtDate(item.start)} → {fmtDate(item.end)}</span>
                <Badge variant="outline" className="text-[9px] h-4 px-1">{item.taskCount} tasks</Badge>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// ─── Read-only Deliverable Card ───
function ReadOnlyDeliverableCard({ deliverable, index, teamMembers }: {
  deliverable: ProjectDeliverable; index: number;
  teamMembers: Array<{ id: string; nome: string; email: string; cargo: string; papel: string; foto_perfil?: string | null }>;
}) {
  const [expanded, setExpanded] = useState(false);
  const color = getColor(index, deliverable.color);
  const tasks = deliverable.project_tasks || [];
  const totalTasks = tasks.length;
  const completedTasks = tasks.filter(t => t.status === 'completed').length;
  const progress = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

  // Unique assignees for this deliverable
  const assigneeIds = [...new Set(tasks.map(t => t.assignee_id).filter(Boolean))] as string[];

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
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <h4 className="font-semibold text-foreground">{deliverable.name}</h4>
                {deliverable.status && (
                  <Badge className={`text-[10px] border-0 gap-1 ${(statusConfig[deliverable.status] || statusConfig.not_started).bg} ${(statusConfig[deliverable.status] || statusConfig.not_started).text}`}>
                    {(statusConfig[deliverable.status] || statusConfig.not_started).icon}
                    {(statusConfig[deliverable.status] || statusConfig.not_started).label}
                  </Badge>
                )}
              </div>
              {deliverable.description && (
                <p className="text-xs text-muted-foreground line-clamp-1 mt-0.5">{deliverable.description}</p>
              )}
            </div>
          </div>
          <div className="flex items-center gap-4 flex-shrink-0">
            {/* Assignee avatars */}
            {assigneeIds.length > 0 && (
              <div className="flex -space-x-2">
                {assigneeIds.slice(0, 4).map(aId => {
                  const member = teamMembers.find(m => m.email === aId || m.id === aId);
                  return (
                    <Avatar key={aId} className="h-7 w-7 border-2 border-background">
                      <AvatarImage src={member?.foto_perfil || undefined} alt={member?.nome || ''} />
                      <AvatarFallback className="text-[8px] bg-primary/10 text-primary font-bold">
                        {member?.nome?.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase() || '?'}
                      </AvatarFallback>
                    </Avatar>
                  );
                })}
                {assigneeIds.length > 4 && (
                  <div className="h-7 w-7 rounded-full bg-muted border-2 border-background flex items-center justify-center text-[9px] font-bold text-muted-foreground">
                    +{assigneeIds.length - 4}
                  </div>
                )}
              </div>
            )}
            <div className="text-right">
              <span className="text-lg font-bold" style={{ color }}>{progress}%</span>
              <p className="text-[10px] text-muted-foreground">{completedTasks}/{totalTasks} tasks</p>
            </div>
            <div className="w-20">
              <Progress value={progress} className="h-2" />
            </div>
            {tasks.length > 0 && (
              <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setExpanded(!expanded)}>
                {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
              </Button>
            )}
          </div>
        </div>
      </div>

      {expanded && tasks.length > 0 && (
        <div className="border-t border-border px-3 sm:px-5 py-3 bg-muted/20 overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="text-xs">Task</TableHead>
                <TableHead className="text-xs hidden sm:table-cell">Assignee</TableHead>
                <TableHead className="text-xs hidden sm:table-cell">Start</TableHead>
                <TableHead className="text-xs hidden sm:table-cell">End</TableHead>
                <TableHead className="text-xs text-right">Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {tasks.map(task => {
                const sc = statusConfig[task.status] || statusConfig.not_started;
                const assignee = task.assignee_id
                  ? teamMembers.find(m => m.email === task.assignee_id || m.id === task.assignee_id)
                  : null;
                return (
                  <TableRow key={task.id}>
                    <TableCell className="text-xs font-medium">
                      {task.name}
                      {task.is_plus && <Badge variant="outline" className="text-[9px] ml-2 px-1 py-0 border-primary/30 text-primary">Plus</Badge>}
                    </TableCell>
                    <TableCell className="text-xs hidden sm:table-cell">
                      {assignee ? (
                        <div className="flex items-center gap-1.5">
                          <Avatar className="h-5 w-5">
                            <AvatarImage src={assignee.foto_perfil || undefined} />
                            <AvatarFallback className="text-[7px]">
                              {assignee.nome?.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase()}
                            </AvatarFallback>
                          </Avatar>
                          <span className="truncate max-w-[100px]">{assignee.nome}</span>
                        </div>
                      ) : '—'}
                    </TableCell>
                    <TableCell className="text-xs hidden sm:table-cell">
                      {task.start_date ? new Date(task.start_date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '—'}
                    </TableCell>
                    <TableCell className="text-xs hidden sm:table-cell">
                      {task.end_date ? new Date(task.end_date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '—'}
                    </TableCell>
                    <TableCell className="text-right">
                      <Badge className={`text-[10px] ${sc.bg} ${sc.text} border-0 gap-1`}>
                        {sc.icon}
                        {sc.label}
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

// ─── Section Card ───
function SectionCard({ icon, title, subtitle, children }: {
  icon: React.ReactNode; title: string; subtitle?: string; children: React.ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-border bg-card shadow-sm overflow-hidden">
      <div className="px-6 py-4 border-b border-border bg-muted/30">
        <h3 className="font-bold text-lg flex items-center gap-2">
          {icon}
          {title}
        </h3>
        {subtitle && <p className="text-sm text-muted-foreground">{subtitle}</p>}
      </div>
      <div className="p-5 sm:p-6">
        {children}
      </div>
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
    const allStartDates = allTasks.map(t => t.start_date).filter(Boolean).map(d => new Date(d!));
    const startDate = allStartDates.length > 0 ? new Date(Math.min(...allStartDates.map(d => d.getTime()))) : null;
    const hasCronoData = allTasks.some(t => t.start_date && t.end_date);

    return { deliverables, allTasks, completedTasks, inProgressTasks, overallProgress, deliveryDate, startDate, hasCronoData };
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

  const { deliverables, allTasks, completedTasks, inProgressTasks, overallProgress, deliveryDate, startDate, hasCronoData } = computed;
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
          <div className="h-1.5 bg-gradient-to-r from-primary via-primary/70 to-accent" />
          <div className="p-6 sm:p-8 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
              <div className="space-y-1.5 min-w-0 flex-1">
                <h1 className="text-2xl sm:text-3xl font-bold text-foreground tracking-tight">{project.nome}</h1>
                {project.cliente && (
                  <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
                    <Briefcase className="h-3.5 w-3.5" />
                    <span className="font-medium">{project.cliente}</span>
                  </div>
                )}
                {project.descricao && (
                  <p className="text-sm text-muted-foreground leading-relaxed max-w-2xl mt-2">{project.descricao}</p>
                )}
                {project.tipo_projeto && (
                  <Badge variant="outline" className="mt-2 text-xs">{project.tipo_projeto}</Badge>
                )}
              </div>
              <div className="flex flex-col items-end gap-1 shrink-0">
                <span className="text-4xl font-bold text-primary">{overallProgress}%</span>
                <span className="text-[10px] text-muted-foreground uppercase tracking-wider font-medium">Overall Progress</span>
                <Progress value={overallProgress} className="h-2.5 w-32 mt-1" />
              </div>
            </div>

            {/* Bento Info Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4 border-t border-border">
              {allMethodologies.length > 0 && (
                <div className="rounded-xl bg-muted/40 p-3 space-y-1.5">
                  <p className="text-[10px] text-muted-foreground uppercase tracking-wider flex items-center gap-1">
                    <Layers className="h-3 w-3" /> Methodology
                  </p>
                  {allMethodologies.map(pm => (
                    <div key={pm.id} className="flex items-center gap-1.5">
                      {pm.methodologies?.icon_url && <img src={pm.methodologies.icon_url} alt="" className="h-4 w-4" />}
                      <span className="text-xs font-semibold">{pm.methodologies?.name}</span>
                    </div>
                  ))}
                </div>
              )}
              <div className="rounded-xl bg-muted/40 p-3">
                <p className="text-[10px] text-muted-foreground uppercase tracking-wider mb-1.5 flex items-center gap-1">
                  <ListChecks className="h-3 w-3" /> Tasks
                </p>
                <div className="flex items-baseline gap-1">
                  <span className="text-xl font-bold text-foreground">{completedTasks.length}</span>
                  <span className="text-sm text-muted-foreground">/ {allTasks.length}</span>
                </div>
                <p className="text-[10px] text-muted-foreground mt-0.5">{inProgressTasks.length} in progress</p>
              </div>
              <div className="rounded-xl bg-muted/40 p-3">
                <p className="text-[10px] text-muted-foreground uppercase tracking-wider mb-1.5 flex items-center gap-1">
                  <BarChart3 className="h-3 w-3" /> Deliverables
                </p>
                <div className="flex items-baseline gap-1">
                  <span className="text-xl font-bold text-foreground">{deliverables.filter(d => d.status === 'completed').length}</span>
                  <span className="text-sm text-muted-foreground">/ {deliverables.length}</span>
                </div>
              </div>
              <div className="rounded-xl bg-muted/40 p-3">
                <p className="text-[10px] text-muted-foreground uppercase tracking-wider mb-1.5 flex items-center gap-1">
                  <Calendar className="h-3 w-3" /> Timeline
                </p>
                {startDate && deliveryDate ? (
                  <p className="text-xs font-semibold">
                    {startDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} → {deliveryDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                  </p>
                ) : (
                  <p className="text-xs text-muted-foreground">Not defined</p>
                )}
              </div>
            </div>

            {/* Team avatars inline */}
            {project.team_members.length > 0 && (
              <div className="flex items-center gap-3 pt-3 border-t border-border">
                <Users className="h-4 w-4 text-muted-foreground" />
                <span className="text-xs text-muted-foreground font-medium">Team:</span>
                <div className="flex -space-x-2">
                  {project.team_members.slice(0, 8).map(m => (
                    <TooltipProvider key={m.id}>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Avatar className="h-8 w-8 border-2 border-background cursor-default">
                            <AvatarImage src={m.foto_perfil || undefined} alt={m.nome} />
                            <AvatarFallback className="text-[9px] bg-primary/10 text-primary font-semibold">
                              {m.nome?.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase()}
                            </AvatarFallback>
                          </Avatar>
                        </TooltipTrigger>
                        <TooltipContent>
                          <p className="font-medium text-xs">{m.nome}</p>
                          <p className="text-[10px] text-muted-foreground">{m.papel || m.cargo}</p>
                        </TooltipContent>
                      </Tooltip>
                    </TooltipProvider>
                  ))}
                  {project.team_members.length > 8 && (
                    <div className="h-8 w-8 rounded-full bg-muted border-2 border-background flex items-center justify-center text-[10px] font-bold text-muted-foreground">
                      +{project.team_members.length - 8}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* ─── OBJECTIVES, SCOPE & PRIORITIES (Bento Grid) ─── */}
        {(project.objectives.length > 0 || project.scope_areas.length > 0 || project.priorities.length > 0) && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {project.objectives.length > 0 && (
              <div className="rounded-2xl border border-border bg-card shadow-sm overflow-hidden">
                <div className="px-5 py-3 border-b border-border bg-muted/30 flex items-center gap-2">
                  <Target className="h-4 w-4 text-primary" />
                  <h4 className="font-bold text-sm">Objectives</h4>
                  <Badge variant="secondary" className="text-[9px] ml-auto">{project.objectives.length}</Badge>
                </div>
                <div className="p-4 space-y-2">
                  {project.objectives.map((obj, i) => (
                    <div key={obj.id} className="flex items-start gap-2 text-sm">
                      <div className="w-5 h-5 rounded-full bg-primary/10 flex items-center justify-center shrink-0 mt-0.5">
                        <span className="text-[10px] font-bold text-primary">{i + 1}</span>
                      </div>
                      <p className="text-muted-foreground leading-relaxed">{obj.objetivo}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
            {project.scope_areas.length > 0 && (
              <div className="rounded-2xl border border-border bg-card shadow-sm overflow-hidden">
                <div className="px-5 py-3 border-b border-border bg-muted/30 flex items-center gap-2">
                  <Compass className="h-4 w-4 text-primary" />
                  <h4 className="font-bold text-sm">Scope Areas</h4>
                  <Badge variant="secondary" className="text-[9px] ml-auto">{project.scope_areas.length}</Badge>
                </div>
                <div className="p-4">
                  <div className="flex flex-wrap gap-2">
                    {project.scope_areas.map(s => (
                      <Badge key={s.id} variant="outline" className="text-xs py-1 px-2.5">
                        {s.area}
                      </Badge>
                    ))}
                  </div>
                </div>
              </div>
            )}
            {project.priorities.length > 0 && (
              <div className="rounded-2xl border border-border bg-card shadow-sm overflow-hidden">
                <div className="px-5 py-3 border-b border-border bg-muted/30 flex items-center gap-2">
                  <Flag className="h-4 w-4 text-primary" />
                  <h4 className="font-bold text-sm">Priorities</h4>
                  <Badge variant="secondary" className="text-[9px] ml-auto">{project.priorities.length}</Badge>
                </div>
                <div className="p-4 space-y-2">
                  {project.priorities.map((p, i) => (
                    <div key={p.id} className="flex items-center gap-2 text-sm">
                      <div className="w-1.5 h-1.5 rounded-full bg-primary shrink-0" />
                      <p className="text-muted-foreground">{p.prioridade}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* ─── PROGRESS OVERVIEW ─── */}
        {deliverables.length > 0 && (
          <SectionCard
            icon={<TrendingUp className="h-5 w-5 text-primary" />}
            title="Progress Overview"
            subtitle="Deliverable completion tracking"
          >
            <div className="flex flex-wrap items-start justify-center gap-6 sm:gap-8">
              {deliverables.map((d, i) => {
                const t = d.project_tasks || [];
                const comp = t.filter(x => x.status === 'completed').length;
                const pct = t.length > 0 ? Math.round((comp / t.length) * 100) : 0;
                return <CircularProgress key={d.id} value={pct} color={getColor(i, d.color)} label={d.name} />;
              })}
            </div>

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
          </SectionCard>
        )}

        {/* ─── TIMELINE (Gantt with avatars) ─── */}
        {hasCronoData && (
          <SectionCard
            icon={<Calendar className="h-5 w-5 text-primary" />}
            title="Project Timeline"
            subtitle="Schedule with team allocation and task distribution"
          >
            <GanttTimeline deliverables={deliverables} teamMembers={project.team_members} />
          </SectionCard>
        )}

        {/* ─── DELIVERABLES & TASKS ─── */}
        {deliverables.length > 0 && (
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <ListChecks className="h-5 w-5 text-primary" />
              <h3 className="font-bold text-lg">Deliverables & Tasks</h3>
              <Badge variant="secondary" className="text-[10px]">{deliverables.length} deliverables</Badge>
            </div>
            {deliverables.map((d, i) => (
              <ReadOnlyDeliverableCard key={d.id} deliverable={d} index={i} teamMembers={project.team_members} />
            ))}
          </div>
        )}

        {/* ─── TEAM SECTION ─── */}
        {project.team_members.length > 0 && (
          <SectionCard
            icon={<Users className="h-5 w-5 text-primary" />}
            title="Allocated Team"
            subtitle={`${project.team_members.length} team members assigned to this project`}
          >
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
                    {m.email && (
                      <p className="text-[10px] text-muted-foreground truncate flex items-center gap-1">
                        <Mail className="h-2.5 w-2.5" /> {m.email}
                      </p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </SectionCard>
        )}

        {/* ─── PREFERENCES ─── */}
        {project.preferences.length > 0 && (
          <SectionCard
            icon={<MessageCircle className="h-5 w-5 text-primary" />}
            title="Communication Preferences"
          >
            <div className="space-y-2">
              {project.preferences.map(p => (
                <div key={p.id} className="text-sm text-muted-foreground bg-muted/30 rounded-lg p-3">
                  {p.estilo_comunicacao}
                </div>
              ))}
            </div>
          </SectionCard>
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

// ─── Wrapper ───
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
