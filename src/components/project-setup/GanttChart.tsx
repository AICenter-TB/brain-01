import { useMemo } from "react";
import type { ProjectDeliverable, ProjectTask } from "@/lib/stores/newProjectSetupStore";

interface GanttChartProps {
  deliverables: ProjectDeliverable[];
  tasks: ProjectTask[];
}

const MONTH_NAMES = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];

const GanttChart = ({ deliverables, tasks }: GanttChartProps) => {
  const { months, bars, startMs, totalMs } = useMemo(() => {
    // Collect all dates
    const allDates: number[] = [];
    tasks.forEach((t) => {
      if (t.startDate) allDates.push(new Date(t.startDate).getTime());
      if (t.endDate) allDates.push(new Date(t.endDate).getTime());
    });

    if (allDates.length < 2) return { months: [], bars: [], startMs: 0, totalMs: 1 };

    const minDate = Math.min(...allDates);
    const maxDate = Math.max(...allDates);
    // Pad 15 days on each side
    const padded = 15 * 24 * 60 * 60 * 1000;
    const sMs = minDate - padded;
    const eMs = maxDate + padded;
    const tMs = eMs - sMs;

    // Generate month markers
    const sDate = new Date(sMs);
    const eDate = new Date(eMs);
    const monthList: { label: string; left: number }[] = [];
    const cursor = new Date(sDate.getFullYear(), sDate.getMonth(), 1);
    while (cursor.getTime() <= eDate.getTime()) {
      const pos = ((cursor.getTime() - sMs) / tMs) * 100;
      if (pos >= 0 && pos <= 100) {
        monthList.push({ label: MONTH_NAMES[cursor.getMonth()], left: pos });
      }
      cursor.setMonth(cursor.getMonth() + 1);
    }

    // Build bars grouped by deliverable
    const barList: {
      label: string;
      left: number;
      width: number;
      color: string;
      isDeliverable: boolean;
    }[] = [];

    deliverables.forEach((d) => {
      const dTasks = tasks.filter((t) => t.deliverableId === d.id && t.startDate && t.endDate);
      if (dTasks.length === 0) return;

      // Deliverable macro bar
      const starts = dTasks.map((t) => new Date(t.startDate!).getTime());
      const ends = dTasks.map((t) => new Date(t.endDate!).getTime());
      const dStart = Math.min(...starts);
      const dEnd = Math.max(...ends);

      barList.push({
        label: d.name,
        left: ((dStart - sMs) / tMs) * 100,
        width: ((dEnd - dStart) / tMs) * 100,
        color: d.color || "hsl(var(--primary))",
        isDeliverable: true,
      });

      // Individual task bars
      dTasks.forEach((t) => {
        const tStart = new Date(t.startDate!).getTime();
        const tEnd = new Date(t.endDate!).getTime();
        barList.push({
          label: t.name,
          left: ((tStart - sMs) / tMs) * 100,
          width: ((tEnd - tStart) / tMs) * 100,
          color: d.color || "hsl(var(--primary))",
          isDeliverable: false,
        });
      });
    });

    return { months: monthList, bars: barList, startMs: sMs, totalMs: tMs };
  }, [deliverables, tasks]);

  if (bars.length === 0) {
    return (
      <div className="text-center py-8 text-sm text-muted-foreground italic">
        Set dates on tasks to see the timeline
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Month headers */}
      <div className="relative h-8 border-b border-border">
        {months.map((m, i) => (
          <span
            key={i}
            className="absolute text-[10px] text-muted-foreground font-medium"
            style={{ left: `${m.left}%`, transform: "translateX(-50%)" }}
          >
            {m.label}
          </span>
        ))}
      </div>

      {/* Bars */}
      <div className="space-y-1.5">
        {bars.map((bar, i) => (
          <div key={i} className="relative h-7 flex items-center">
            <div
              className="absolute h-full rounded-md flex items-center px-2 overflow-hidden"
              style={{
                left: `${bar.left}%`,
                width: `${Math.max(bar.width, 2)}%`,
                backgroundColor: bar.color,
                opacity: bar.isDeliverable ? 0.85 : 0.6,
              }}
            >
              <span className="text-[9px] text-white font-medium truncate whitespace-nowrap">
                {bar.label}
              </span>
            </div>
          </div>
        ))}
      </div>

      {/* Legend */}
      <div className="flex flex-wrap gap-4 pt-2 border-t border-border">
        {deliverables.map((d) => {
          const dTasks = tasks.filter((t) => t.deliverableId === d.id && t.startDate && t.endDate);
          if (dTasks.length === 0) return null;
          const starts = dTasks.map((t) => new Date(t.startDate!).getTime());
          const ends = dTasks.map((t) => new Date(t.endDate!).getTime());
          const dStart = new Date(Math.min(...starts));
          const dEnd = new Date(Math.max(...ends));
          const fmt = (dt: Date) =>
            `${String(dt.getDate()).padStart(2, "0")}/${String(dt.getMonth() + 1).padStart(2, "0")}`;

          return (
            <div key={d.id} className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <div
                className="w-2.5 h-2.5 rounded-full"
                style={{ backgroundColor: d.color || "hsl(var(--primary))" }}
              />
              <span>
                {d.name}: {fmt(dStart)} a {fmt(dEnd)}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default GanttChart;
