import { useMemo } from "react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import type { ProjectDeliverable, ProjectTask, TeamMember } from "@/lib/stores/newProjectSetupStore";

interface GanttChartProps {
  deliverables: ProjectDeliverable[];
  tasks: ProjectTask[];
  teamMembers?: TeamMember[];
}

const MONTH_NAMES = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];

const GanttChart = ({ deliverables, tasks, teamMembers = [] }: GanttChartProps) => {
  const { months, rows, startMs, totalMs } = useMemo(() => {
    const allDates: number[] = [];
    tasks.forEach((t) => {
      if (t.startDate) allDates.push(new Date(t.startDate).getTime());
      if (t.endDate) allDates.push(new Date(t.endDate).getTime());
    });

    if (allDates.length < 2) return { months: [], rows: [], startMs: 0, totalMs: 1 };

    const minDate = Math.min(...allDates);
    const maxDate = Math.max(...allDates);
    const padded = 10 * 24 * 60 * 60 * 1000;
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

    // Build only task rows (no deliverable macro bars) for compactness
    const rowList: {
      taskId: string;
      label: string;
      left: number;
      width: number;
      color: string;
      assigneeId: string | null;
    }[] = [];

    deliverables.forEach((d) => {
      const dTasks = tasks
        .filter((t) => t.deliverableId === d.id && t.startDate && t.endDate)
        .sort((a, b) => new Date(a.startDate!).getTime() - new Date(b.startDate!).getTime());

      dTasks.forEach((t) => {
        const tStart = new Date(t.startDate!).getTime();
        const tEnd = new Date(t.endDate!).getTime();
        rowList.push({
          taskId: t.id,
          label: t.name,
          left: ((tStart - sMs) / tMs) * 100,
          width: Math.max(((tEnd - tStart) / tMs) * 100, 1.5),
          color: d.color || "hsl(var(--primary))",
          assigneeId: t.assigneeId,
        });
      });
    });

    return { months: monthList, rows: rowList, startMs: sMs, totalMs: tMs };
  }, [deliverables, tasks]);

  const getAssigneeMember = (assigneeId: string | null) => {
    if (!assigneeId) return null;
    return teamMembers.find(m => m.id === assigneeId || m.profileId === assigneeId) || null;
  };

  const getInitials = (name: string) => {
    return name.split(" ").map(n => n[0]).join("").toUpperCase().slice(0, 2);
  };

  if (rows.length === 0) {
    return (
      <div className="text-center py-8 text-sm text-muted-foreground italic">
        Set dates on tasks to see the timeline
      </div>
    );
  }

  return (
    <div className="space-y-0">
      {/* Month header row */}
      <div className="relative flex h-8 border-b border-border mb-1">
        {months.map((m, i) => (
          <div
            key={i}
            className="flex items-center justify-center text-[11px] font-semibold text-muted-foreground border-r border-border/40 last:border-r-0"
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

      {/* Task rows - compact */}
      <div className="relative space-y-[3px]">
        {/* Vertical grid lines */}
        {months.map((m, i) => (
          <div
            key={`grid-${i}`}
            className="absolute top-0 bottom-0 border-l border-border/20"
            style={{ left: `${m.left}%` }}
          />
        ))}

        {rows.map((row) => {
          const member = getAssigneeMember(row.assigneeId);
          return (
            <div key={row.taskId} className="relative h-[26px] flex items-center">
              {/* Avatar positioned at bar start */}
              {member && (
                <div
                  className="absolute z-10"
                  style={{ left: `${Math.max(row.left - 1.2, 0)}%` }}
                >
                  <Avatar className="h-5 w-5 border border-background shadow-sm">
                    <AvatarImage src={member.avatarUrl || undefined} />
                    <AvatarFallback className="text-[7px] font-bold bg-muted">
                      {getInitials(member.name)}
                    </AvatarFallback>
                  </Avatar>
                </div>
              )}

              {/* Bar */}
              <div
                className="absolute h-[20px] rounded-md flex items-center px-1.5 overflow-hidden shadow-sm"
                style={{
                  left: `${row.left}%`,
                  width: `${row.width}%`,
                  backgroundColor: row.color,
                  opacity: 0.85,
                }}
                title={row.label}
              >
                <span className="text-[8px] text-white font-semibold truncate whitespace-nowrap leading-none">
                  {row.label}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Legend - compact colored dots */}
      <div className="flex flex-wrap gap-3 pt-3 mt-2 border-t border-border">
        {deliverables.map((d) => {
          const dTasks = tasks.filter((t) => t.deliverableId === d.id && t.startDate && t.endDate);
          if (dTasks.length === 0) return null;

          return (
            <div key={d.id} className="flex items-center gap-1.5 text-[10px] text-muted-foreground">
              <div
                className="w-2.5 h-2.5 rounded-full shrink-0"
                style={{ backgroundColor: d.color || "hsl(var(--primary))" }}
              />
              <span className="font-medium">{d.name}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default GanttChart;
