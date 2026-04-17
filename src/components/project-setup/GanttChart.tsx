import { useMemo, useState } from "react";
import type { ProjectDeliverable, ProjectTask, TeamMember } from "@/lib/stores/newProjectSetupStore";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Expand, Calendar } from "lucide-react";

interface GanttChartProps {
  deliverables: ProjectDeliverable[];
  tasks: ProjectTask[];
  teamMembers?: TeamMember[];
  compact?: boolean;
  showAvatars?: boolean;
}

const MONTH_NAMES = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];

/** Pack bars into rows so that non-overlapping bars share the same row */
function packIntoRows(bars: { left: number; right: number; index: number }[]): number[] {
  const rowEnds: number[] = []; // tracks the rightmost end of each row
  const assignment = new Array(bars.length).fill(0);

  // Sort by start position
  const sorted = [...bars].sort((a, b) => a.left - b.left);

  for (const bar of sorted) {
    let placed = false;
    for (let r = 0; r < rowEnds.length; r++) {
      if (bar.left >= rowEnds[r] + 1) { // 1% gap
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

const FALLBACK_COLORS = [
  "#7c3aed", "#2563eb", "#059669", "#d97706", "#dc2626",
  "#0891b2", "#c026d3", "#4f46e5", "#ea580c", "#16a34a",
  "#6d28d9", "#0284c7", "#b91c1c", "#ca8a04", "#9333ea",
];

const GanttChartInner = ({ deliverables, tasks, teamMembers = [], compact = false, showAvatars = true }: GanttChartProps) => {
  // Build a color map: ensure each deliverable gets a unique color
  const deliverableColorMap = useMemo(() => {
    const map: Record<string, string> = {};
    const usedColors = new Set<string>();
    deliverables.forEach((d, i) => {
      if (d.color && !usedColors.has(d.color)) {
        map[d.id] = d.color;
        usedColors.add(d.color);
      } else {
        // Find next unused color from palette
        const available = FALLBACK_COLORS.find(c => !usedColors.has(c));
        const color = available || FALLBACK_COLORS[i % FALLBACK_COLORS.length];
        map[d.id] = color;
        usedColors.add(color);
      }
    });
    return map;
  }, [deliverables]);

  const { months, bars, rowAssignments, totalRows, startMs, totalMs } = useMemo(() => {
    const allDates: number[] = [];
    tasks.forEach((t) => {
      if (t.startDate) allDates.push(new Date(t.startDate).getTime());
      if (t.endDate) allDates.push(new Date(t.endDate).getTime());
    });

    if (allDates.length < 2) return { months: [], bars: [], rowAssignments: [], totalRows: 0, startMs: 0, totalMs: 1 };

    const minDate = Math.min(...allDates);
    const maxDate = Math.max(...allDates);
    const padded = 7 * 24 * 60 * 60 * 1000;
    const sMs = minDate - padded;
    const eMs = maxDate + padded;
    const tMs = eMs - sMs;

    // Generate month markers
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
      if (width > 0) {
        monthList.push({ label: MONTH_NAMES[cursor.getMonth()], left, width });
      }
      cursor.setMonth(cursor.getMonth() + 1);
    }

    // Build bars
    const barList: {
      taskId: string;
      label: string;
      left: number;
      width: number;
      right: number;
      color: string;
      assigneeIds: string[];
      index: number;
    }[] = [];

    let idx = 0;

    if (deliverables.length > 0) {
      // Legacy mode: group bars by deliverable color
      deliverables.forEach((d) => {
        const dTasks = tasks
          .filter((t) => t.deliverableId === d.id && t.startDate && t.endDate)
          .sort((a, b) => new Date(a.startDate!).getTime() - new Date(b.startDate!).getTime());

        const barColor = deliverableColorMap[d.id] || FALLBACK_COLORS[0];

        dTasks.forEach((t) => {
          const tStart = new Date(t.startDate!).getTime();
          const tEnd = new Date(t.endDate!).getTime();
          const left = ((tStart - sMs) / tMs) * 100;
          const width = Math.max(((tEnd - tStart) / tMs) * 100, 2);
          barList.push({
            taskId: t.id,
            label: t.name,
            left,
            width,
            right: left + width,
            color: barColor,
            assigneeIds: t.assigneeIds,
            index: idx,
          });
          idx++;
        });
      });
    } else {
      // Flat mode: all tasks share a color rotation
      const sorted = tasks
        .filter((t) => t.startDate && t.endDate)
        .sort((a, b) => new Date(a.startDate!).getTime() - new Date(b.startDate!).getTime());

      sorted.forEach((t, i) => {
        const tStart = new Date(t.startDate!).getTime();
        const tEnd = new Date(t.endDate!).getTime();
        const left = ((tStart - sMs) / tMs) * 100;
        const width = Math.max(((tEnd - tStart) / tMs) * 100, 2);
        barList.push({
          taskId: t.id,
          label: t.name,
          left,
          width,
          right: left + width,
          color: t.color || FALLBACK_COLORS[i % FALLBACK_COLORS.length],
          assigneeIds: t.assigneeIds,
          index: idx,
        });
        idx++;
      });
    }

    const assignments = packIntoRows(barList.map(b => ({ left: b.left, right: b.right, index: b.index })));
    const maxRow = assignments.length > 0 ? Math.max(...assignments) + 1 : 0;

    return { months: monthList, bars: barList, rowAssignments: assignments, totalRows: maxRow, startMs: sMs, totalMs: tMs };
  }, [deliverables, tasks, deliverableColorMap]);

  const getAssigneeMember = (assigneeIds: string[]) => {
    if (!assigneeIds || assigneeIds.length === 0) return null;
    return teamMembers.find(m => assigneeIds.includes(m.id) || assigneeIds.includes(m.profileId || '')) || null;
  };

  const getInitials = (name: string) => {
    return name.split(" ").map(n => n[0]).join("").toUpperCase().slice(0, 2);
  };

  if (bars.length === 0) {
    return (
      <div className="text-center py-8 text-sm text-muted-foreground italic">
        Set dates on tasks to see the timeline
      </div>
    );
  }

  const ROW_HEIGHT = compact ? 26 : 36;
  const chartHeight = totalRows * ROW_HEIGHT;

  // Compute deliverable date ranges for legend
  const deliverableDateRanges = deliverables.map(d => {
    const dTasks = tasks.filter(t => t.deliverableId === d.id && t.startDate && t.endDate);
    if (dTasks.length === 0) return null;
    const starts = dTasks.map(t => new Date(t.startDate!));
    const ends = dTasks.map(t => new Date(t.endDate!));
    const minStart = new Date(Math.min(...starts.map(d => d.getTime())));
    const maxEnd = new Date(Math.max(...ends.map(d => d.getTime())));
    return { deliverable: d, start: minStart, end: maxEnd };
  }).filter(Boolean);

  const formatDate = (d: Date) => {
    return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
  };

  return (
    <div className="space-y-0">
      {/* Title bar - hidden in compact */}
      {!compact && (
        <div className="bg-primary rounded-t-xl py-2 px-4 text-center">
          <span className="text-primary-foreground font-bold text-sm tracking-wide">Strategy Cronograma</span>
        </div>
      )}

      {/* Month header row */}
      <div className={`relative flex border-b border-border/60 bg-muted/40 ${compact ? "h-5" : "h-8"}`}>
        {months.map((m, i) => (
          <div
            key={i}
            className={`flex items-center justify-center font-semibold text-muted-foreground border-r border-border/50 last:border-r-0 ${compact ? "text-[8px]" : "text-[11px]"}`}
            style={{
              position: "absolute",
              left: `${m.left}%`,
              width: `${m.width}%`,
            }}
          >
            {m.label}
          </div>
        ))}
      </div>

      {/* Chart area */}
      <div className="relative bg-background/50" style={{ height: `${chartHeight + (compact ? 6 : 12)}px` }}>
        {/* Vertical grid lines - stronger visibility */}
        {months.map((m, i) => (
          <div
            key={`grid-${i}`}
            className={`absolute top-0 bottom-0 border-l ${compact ? "border-border/30" : "border-border/50"}`}
            style={{ left: `${m.left}%` }}
          />
        ))}

      {/* Bars */}
        {bars.map((bar) => {
          const row = rowAssignments[bar.index];
          const top = row * ROW_HEIGHT + (compact ? 3 : 6);
          const barH = compact ? 18 : 26;
          const assignee = showAvatars ? getAssigneeMember(bar.assigneeIds) : null;
          const avatarSize = compact ? 14 : 20;
          return (
            <div
              key={bar.taskId}
              className="absolute flex items-center overflow-visible cursor-default"
              style={{
                left: `${bar.left}%`,
                width: `${bar.width}%`,
                top: `${top}px`,
                height: `${barH}px`,
              }}
              title={`${bar.label}${assignee ? ` — ${assignee.name}` : ''}`}
            >
              {/* Avatar positioned before the bar */}
              {assignee && (
                <div
                  className="shrink-0 rounded-full overflow-hidden border border-background z-10"
                  style={{ width: avatarSize, height: avatarSize, minWidth: avatarSize, marginRight: -2 }}
                >
                  {assignee.avatarUrl ? (
                    <img src={assignee.avatarUrl} alt={assignee.name} className="w-full h-full object-cover" />
                  ) : (
                    <div
                      className="w-full h-full flex items-center justify-center font-bold text-white"
                      style={{ backgroundColor: bar.color, fontSize: compact ? 5 : 7 }}
                    >
                      {getInitials(assignee.name)}
                    </div>
                  )}
                </div>
              )}
              <div
                className="flex-1 h-full rounded-md flex items-center px-1 overflow-hidden shadow-sm"
                style={{ backgroundColor: bar.color }}
              >
                <span className={`text-white font-semibold truncate whitespace-nowrap leading-none drop-shadow-sm ${compact ? "text-[7px]" : "text-[9px]"}`}>
                  {bar.label}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Legend - Deliverable date ranges (only when deliverables exist) */}
      {deliverableDateRanges.length > 0 && (
        <div className={`${compact ? "pt-1.5 mt-0.5" : "border-t border-border pt-3 mt-1"}`}>
          {!compact && (
            <h4 className="text-xs font-semibold text-foreground mb-2 flex items-center gap-1.5">
              📋 Project Deliverables
            </h4>
          )}
          <div className={`flex flex-wrap ${compact ? "gap-x-3 gap-y-1" : "gap-x-5 gap-y-1.5"}`}>
            {deliverableDateRanges.map((item) => {
              if (!item) return null;
              const dotColor = deliverableColorMap[item.deliverable.id] || FALLBACK_COLORS[0];
              return (
                <div key={item.deliverable.id} className={`flex items-center gap-1 text-muted-foreground ${compact ? "text-[8px]" : "text-[11px]"}`}>
                  <div
                    className={`rounded-full shrink-0 ${compact ? "w-1.5 h-1.5" : "w-2.5 h-2.5"}`}
                    style={{ backgroundColor: dotColor }}
                  />
                  <span className="font-medium text-foreground">{item.deliverable.name}:</span>
                  <span>{formatDate(item.start)} à {formatDate(item.end)}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

const GanttChart = (props: GanttChartProps) => {
  const [showFullscreen, setShowFullscreen] = useState(false);
  const hasDates = props.tasks.some(t => t.startDate && t.endDate);

  return (
    <>
      <div className="relative">
        {hasDates && !props.compact && (
          <div className="flex justify-end mb-2">
            <Button
              variant="ghost"
              size="sm"
              className="gap-1.5 text-xs text-muted-foreground hover:text-foreground h-7 px-2"
              onClick={() => setShowFullscreen(true)}
            >
              <Expand className="h-3.5 w-3.5" />
              Expand
            </Button>
          </div>
        )}
        <GanttChartInner {...props} />
      </div>

      <Dialog open={showFullscreen} onOpenChange={setShowFullscreen}>
        <DialogContent className="max-w-6xl w-[95vw] max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Calendar className="h-5 w-5 text-primary" />
              Cronograma — Macro View
            </DialogTitle>
          </DialogHeader>
          <div className="mt-4">
            <GanttChartInner {...props} compact={false} />
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
};

export default GanttChart;
