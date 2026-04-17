import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { Calendar, Eye, Expand } from "lucide-react";
import type { ProjectDetails, ProjectDeliverable, ProjectTask } from "@/hooks/useProjectDetails";

// ─── Constants ───
const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const FALLBACK_COLORS = [
  "#7c3aed", "#2563eb", "#059669", "#d97706", "#dc2626",
  "#0891b2", "#c026d3", "#4f46e5", "#ea580c", "#16a34a",
  "#6d28d9", "#0284c7", "#b91c1c", "#ca8a04", "#9333ea",
];

// ─── Bin-packing: non-overlapping bars share the same row ───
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

// ─── Format date helper ───
function fmtDate(d: Date) {
  return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`;
}

// ─── Gantt Renderer ───
interface GanttRendererProps {
  deliverables: ProjectDeliverable[];
  compact?: boolean;
  teamMembers?: ProjectDetails["team_members"];
  onViewMacro?: () => void;
}

function GanttRenderer({ deliverables, compact = false, teamMembers = [], onViewMacro }: GanttRendererProps) {
  // Build unique color map
  const deliverableColorMap = useMemo(() => {
    const map: Record<string, string> = {};
    const usedColors = new Set<string>();
    deliverables.forEach((d, i) => {
      if (d.color && !usedColors.has(d.color)) {
        map[d.id] = d.color;
        usedColors.add(d.color);
      } else {
        const available = FALLBACK_COLORS.find(c => !usedColors.has(c));
        const color = available || FALLBACK_COLORS[i % FALLBACK_COLORS.length];
        map[d.id] = color;
        usedColors.add(color);
      }
    });
    return map;
  }, [deliverables]);

  const { months, bars, rowAssignments, totalRows } = useMemo(() => {
    const allDates: number[] = [];
    deliverables.forEach(d => {
      (d.project_tasks || []).forEach(t => {
        if (t.start_date) allDates.push(new Date(t.start_date).getTime());
        if (t.end_date) allDates.push(new Date(t.end_date).getTime());
      });
      // Include block due_date as a reference point for the timeline
      if (d.due_date) allDates.push(new Date(d.due_date).getTime());
    });

    if (allDates.length < 2) return { months: [], bars: [], rowAssignments: [], totalRows: 0 };

    const minDate = Math.min(...allDates);
    const maxDate = Math.max(...allDates);
    const padded = 7 * 24 * 60 * 60 * 1000;
    const sMs = minDate - padded;
    const eMs = maxDate + padded;
    const tMs = eMs - sMs;

    // Month markers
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

    // Build bars
    const barList: {
      taskId: string; label: string; left: number; width: number; right: number;
      color: string; assigneeId: string | null; index: number;
      startDate: Date; endDate: Date; deliverableName: string;
      isBlock?: boolean;
    }[] = [];
    let idx = 0;

    deliverables.forEach(d => {
      const dTasks = (d.project_tasks || [])
        .filter(t => t.start_date && t.end_date)
        .sort((a, b) => new Date(a.start_date!).getTime() - new Date(b.start_date!).getTime());

      const barColor = deliverableColorMap[d.id] || FALLBACK_COLORS[0];

      // Render a block-level bar when due_date is set and there are no dated tasks
      if (d.due_date && dTasks.length === 0) {
        const dueMs = new Date(d.due_date).getTime();
        // Block bar spans from project start to its due date
        const startMs = sMs + padded;
        const left = ((Math.min(startMs, dueMs) - sMs) / tMs) * 100;
        const width = Math.max(((dueMs - Math.min(startMs, dueMs)) / tMs) * 100, 2);
        barList.push({
          taskId: `block-${d.id}`,
          label: `${d.name} (block)`,
          left, width, right: left + width,
          color: barColor, assigneeId: null, index: idx,
          startDate: new Date(Math.min(startMs, dueMs)),
          endDate: new Date(dueMs),
          deliverableName: d.name,
          isBlock: true,
        });
        idx++;
      }

      dTasks.forEach(t => {
        const tStart = new Date(t.start_date!).getTime();
        const tEnd = new Date(t.end_date!).getTime();
        const left = ((tStart - sMs) / tMs) * 100;
        const width = Math.max(((tEnd - tStart) / tMs) * 100, 2);
        barList.push({
          taskId: t.id, label: t.name, left, width, right: left + width,
          color: barColor, assigneeId: t.assignee_id || null, index: idx,
          startDate: new Date(tStart), endDate: new Date(tEnd),
          deliverableName: d.name,
        });
        idx++;
      });
    });

    const assignments = packIntoRows(barList.map(b => ({ left: b.left, right: b.right, index: b.index })));
    const maxRow = assignments.length > 0 ? Math.max(...assignments) + 1 : 0;

    return { months: monthList, bars: barList, rowAssignments: assignments, totalRows: maxRow };
  }, [deliverables, deliverableColorMap]);

  // Deliverable date ranges for legend
  const deliverableDateRanges = useMemo(() => {
    return deliverables.map(d => {
      const dTasks = (d.project_tasks || []).filter(t => t.start_date && t.end_date);
      if (dTasks.length === 0) return null;
      const starts = dTasks.map(t => new Date(t.start_date!).getTime());
      const ends = dTasks.map(t => new Date(t.end_date!).getTime());
      return {
        deliverable: d,
        start: new Date(Math.min(...starts)),
        end: new Date(Math.max(...ends)),
        taskCount: dTasks.length,
      };
    }).filter(Boolean) as { deliverable: ProjectDeliverable; start: Date; end: Date; taskCount: number }[];
  }, [deliverables]);

  if (bars.length === 0) {
    return (
      <div className="text-center py-8 text-sm text-muted-foreground italic">
        No tasks with dates defined yet
      </div>
    );
  }

  const ROW_HEIGHT = compact ? 28 : 38;
  const chartHeight = totalRows * ROW_HEIGHT;

  return (
    <div className="space-y-0">
      {/* Title bar */}
      {!compact && (
        <div className="bg-primary rounded-t-xl py-2.5 px-4 text-center">
          <span className="text-primary-foreground font-bold text-sm tracking-wide">
            Strategy Cronograma
          </span>
        </div>
      )}

      {/* Month header */}
      <div className={`relative flex border-b border-border/60 bg-muted/40 ${compact ? "h-6" : "h-9"}`}>
        {months.map((m, i) => (
          <div
            key={i}
            className={`flex items-center justify-center font-semibold text-muted-foreground border-r border-border/50 last:border-r-0 ${compact ? "text-[9px]" : "text-xs"}`}
            style={{ position: "absolute", left: `${m.left}%`, width: `${m.width}%` }}
          >
            {m.label}
          </div>
        ))}
      </div>

      {/* Chart area */}
      <div className="relative bg-background/50" style={{ height: `${chartHeight + (compact ? 8 : 14)}px` }}>
        {/* Grid lines */}
        {months.map((m, i) => (
          <div key={`grid-${i}`} className="absolute top-0 bottom-0 border-l border-border/40"
            style={{ left: `${m.left}%` }} />
        ))}

        {/* Today marker */}
        {(() => {
          const now = Date.now();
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
          const todayLeft = ((now - sMs) / tMs) * 100;
          if (todayLeft < 0 || todayLeft > 100) return null;
          return (
            <div className="absolute top-0 bottom-0 w-[2px] bg-destructive/60 z-10"
              style={{ left: `${todayLeft}%` }}>
              <div className="absolute -top-1 -left-[7px] w-4 h-4 rounded-full bg-destructive/80 border-2 border-background" />
            </div>
          );
        })()}

        {/* Bars */}
        <TooltipProvider delayDuration={200}>
          {bars.map((bar) => {
            const row = rowAssignments[bar.index];
            const top = row * ROW_HEIGHT + (compact ? 4 : 7);
            const barH = compact ? 20 : 28;
            const assignee = bar.assigneeId
              ? teamMembers.find(m => m.id === bar.assigneeId)
              : null;

            return (
              <Tooltip key={bar.taskId}>
                <TooltipTrigger asChild>
                  <div
                    className="absolute flex items-center overflow-visible group cursor-pointer"
                    style={{ left: `${bar.left}%`, width: `${bar.width}%`, top: `${top}px`, height: `${barH}px` }}
                  >
                    <div
                      className="flex-1 h-full rounded-md flex items-center px-1.5 overflow-hidden shadow-sm transition-all group-hover:shadow-lg group-hover:brightness-110 group-hover:scale-y-110"
                      style={{ backgroundColor: bar.color }}
                    >
                      <span className={`text-white font-semibold truncate whitespace-nowrap leading-none drop-shadow-sm ${compact ? "text-[8px]" : "text-[10px]"}`}>
                        {bar.label}
                      </span>
                      {!compact && (
                        <span className="ml-auto text-white/80 text-[8px] font-medium whitespace-nowrap drop-shadow-sm pl-1">
                          {fmtDate(bar.startDate)} – {fmtDate(bar.endDate)}
                        </span>
                      )}
                    </div>
                  </div>
                </TooltipTrigger>
                <TooltipContent side="top" className="max-w-xs p-3 space-y-1.5">
                  <p className="font-semibold text-sm">{bar.label}</p>
                  <p className="text-xs text-muted-foreground">{bar.deliverableName}</p>
                  <p className="text-xs">{fmtDate(bar.startDate)} → {fmtDate(bar.endDate)}</p>
                  {assignee ? (
                    <div className="flex items-center gap-2 pt-1 border-t border-border">
                      {assignee.foto_perfil ? (
                        <img src={assignee.foto_perfil} alt={assignee.nome} className="w-6 h-6 rounded-full object-cover ring-1 ring-border" />
                      ) : (
                        <span className="w-6 h-6 rounded-full bg-primary/10 text-primary flex items-center justify-center text-[10px] font-bold">
                          {assignee.nome.charAt(0).toUpperCase()}
                        </span>
                      )}
                      <div>
                        <p className="text-xs font-medium">{assignee.nome}</p>
                        <p className="text-[10px] text-muted-foreground">{assignee.cargo || assignee.papel}</p>
                      </div>
                    </div>
                  ) : (
                    <p className="text-[10px] text-muted-foreground italic pt-1 border-t border-border">No responsible assigned</p>
                  )}
                </TooltipContent>
              </Tooltip>
            );
          })}
        </TooltipProvider>
      </div>

      {/* Legend + View macro button */}
      <div className={`${compact ? "pt-2 mt-1" : "border-t border-border pt-3 mt-1"}`}>
        <div className="flex items-center justify-between mb-2">
          {!compact && (
            <h4 className="text-xs font-semibold text-foreground flex items-center gap-1.5">
              📋 Project Deliverables
            </h4>
          )}
        </div>
        <div className={`flex flex-wrap ${compact ? "gap-x-3 gap-y-1" : "gap-x-5 gap-y-2"}`}>
          {deliverableDateRanges.map((item) => {
            const dotColor = deliverableColorMap[item.deliverable.id] || FALLBACK_COLORS[0];
            return (
              <div key={item.deliverable.id}
                className={`flex items-center gap-1.5 text-muted-foreground ${compact ? "text-[9px]" : "text-[11px]"}`}>
                <div className={`rounded-full shrink-0 ${compact ? "w-2 h-2" : "w-2.5 h-2.5"}`}
                  style={{ backgroundColor: dotColor }} />
                <span className="font-medium text-foreground">{item.deliverable.name}:</span>
                <span className="text-muted-foreground">
                  {fmtDate(item.start)} à {fmtDate(item.end)}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// ─── Main Export ───
interface ProjectGanttChartProps {
  project: ProjectDetails;
}

export function ProjectGanttChart({ project }: ProjectGanttChartProps) {
  const [showFullscreen, setShowFullscreen] = useState(false);

  const deliverables = project.deliverables || [];
  const hasDates = deliverables.some(d =>
    (d.project_tasks || []).some(t => t.start_date && t.end_date)
  );

  // Compute project date summary
  const dateSummary = useMemo(() => {
    const allTasks = deliverables.flatMap(d => d.project_tasks || []);
    const withDates = allTasks.filter(t => t.start_date && t.end_date);
    if (withDates.length === 0) return null;

    const starts = withDates.map(t => new Date(t.start_date!).getTime());
    const ends = withDates.map(t => new Date(t.end_date!).getTime());
    return {
      start: new Date(Math.min(...starts)),
      end: new Date(Math.max(...ends)),
      totalTasks: withDates.length,
      totalDeliverables: deliverables.filter(d =>
        (d.project_tasks || []).some(t => t.start_date && t.end_date)
      ).length,
    };
  }, [deliverables]);

  return (
    <>
      <div className="rounded-2xl border border-border bg-card shadow-sm overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-border bg-muted/30">
          <div className="flex items-center justify-between flex-wrap gap-3">
            <div>
              <h3 className="text-lg font-bold text-foreground flex items-center gap-2">
                <Calendar className="h-5 w-5 text-primary" />
                Cronograma Project Framework
              </h3>
              <p className="text-sm text-muted-foreground">
                Graphic representation of deliverables and tasks timeline
              </p>
            </div>
            <div className="flex items-center gap-3 flex-wrap">
              {dateSummary && (
                <div className="hidden md:flex items-center gap-4 text-xs text-muted-foreground">
                  <span>{dateSummary.totalDeliverables} deliverables</span>
                  <span>{dateSummary.totalTasks} tasks</span>
                  <span>
                    {fmtDate(dateSummary.start)} → {fmtDate(dateSummary.end)}
                  </span>
                </div>
              )}
              {hasDates && (
                <Button variant="outline" size="sm" className="gap-1.5 shrink-0"
                  onClick={() => setShowFullscreen(true)}>
                  <Expand className="h-3.5 w-3.5" />
                  Expand
                </Button>
              )}
            </div>
          </div>
        </div>

        {/* Chart */}
        <div className="p-5">
          <GanttRenderer deliverables={deliverables} teamMembers={project.team_members} onViewMacro={() => setShowFullscreen(true)} />
        </div>
      </div>

      {/* Fullscreen Dialog */}
      <Dialog open={showFullscreen} onOpenChange={setShowFullscreen}>
        <DialogContent className="max-w-6xl w-[95vw] max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Calendar className="h-5 w-5 text-primary" />
              Deliverable Cronogram — {project.nome}
            </DialogTitle>
          </DialogHeader>
          <div className="mt-4">
            <GanttRenderer deliverables={deliverables} teamMembers={project.team_members} />
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
