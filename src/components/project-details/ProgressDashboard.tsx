import { useMemo } from "react";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { format } from "date-fns";
import {
  CheckCircle2, ListChecks, Layers, Sparkles, TrendingUp, CalendarIcon
} from "lucide-react";
import type { ProjectDetails, ProjectDeliverable } from "@/hooks/useProjectDetails";

// ─── Color palette ───
const COLORS = [
  '#EF4444', '#F97316', '#EAB308', '#22C55E', '#14B8A6',
  '#3B82F6', '#6366F1', '#A855F7', '#EC4899', '#F43F5E',
];

function getColor(i: number, c?: string | null) {
  return c || COLORS[i % COLORS.length];
}

// ─── Circular Progress ───
function CircularProgress({ value, size = 90, color = 'hsl(var(--primary))', label }: {
  value: number; size?: number; color?: string; label?: string;
}) {
  const strokeWidth = 7;
  const r = (size - strokeWidth) / 2;
  const circ = 2 * Math.PI * r;
  const offset = circ - (value / 100) * circ;

  return (
    <div className="flex flex-col items-center gap-2">
      <div className="relative" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90">
          <circle cx={size / 2} cy={size / 2} r={r} fill="none"
            stroke="hsl(var(--muted))" strokeWidth={strokeWidth} />
          <circle cx={size / 2} cy={size / 2} r={r} fill="none"
            stroke={color} strokeWidth={strokeWidth}
            strokeDasharray={circ} strokeDashoffset={offset}
            strokeLinecap="round"
            className="transition-all duration-700 ease-out" />
        </svg>
        <span className="absolute inset-0 flex items-center justify-center text-base font-bold text-foreground">
          {value}%
        </span>
      </div>
      {label && (
        <p className="text-[11px] text-muted-foreground text-center max-w-[100px] leading-tight font-medium">
          {label}
        </p>
      )}
    </div>
  );
}

// ─── Counter Card ───
function CounterCard({ icon, label, completed, total, color }: {
  icon: React.ReactNode; label: string; completed: number; total: number; color: string;
}) {
  const pct = total > 0 ? Math.round((completed / total) * 100) : 0;

  return (
    <div className="rounded-xl border border-border bg-card p-4 space-y-3 hover:shadow-md transition-shadow">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg flex items-center justify-center" style={{ backgroundColor: `${color}15` }}>
            {icon}
          </div>
          <span className="text-xs font-medium text-muted-foreground">{label}</span>
        </div>
        <Badge variant="outline" className="text-[10px] font-semibold">{pct}%</Badge>
      </div>
      <div className="space-y-1.5">
        <div className="flex items-baseline justify-between">
          <span className="text-2xl font-bold text-foreground">{completed}</span>
          <span className="text-sm text-muted-foreground">/ {total}</span>
        </div>
        <Progress value={pct} className="h-2" />
      </div>
    </div>
  );
}

interface ProgressDashboardProps {
  project: ProjectDetails;
}

export function ProgressDashboard({ project }: ProgressDashboardProps) {
  const metrics = useMemo(() => {
    const deliverables = project.deliverables || [];
    const allTasks = deliverables.flatMap(d => d.project_tasks || []);
    const allPlusTasks = allTasks.filter(t => t.is_plus);
    const completedTasks = allTasks.filter(t => t.status === 'completed');
    const completedPlusTasks = allPlusTasks.filter(t => t.status === 'completed');
    const completedDeliverables = deliverables.filter(d => d.status === 'completed' || (
      (d.project_tasks || []).length > 0 && (d.project_tasks || []).every(x => x.status === 'completed')
    ));
    const overallProgress = allTasks.length > 0
      ? Math.round((completedTasks.length / allTasks.length) * 100) : 0;

    const deliverableProgress = deliverables.map((d, i) => {
      const tasks = d.project_tasks || [];
      const comp = tasks.filter(x => x.status === 'completed').length;
      const pct = d.completion_percentage ?? (tasks.length > 0 ? Math.round((comp / tasks.length) * 100) : 0);
      return { ...d, pct, completed: comp, total: tasks.length, color: getColor(i, d.color) };
    });

    return {
      deliverables,
      allTasks,
      allPlusTasks,
      completedTasks,
      completedPlusTasks,
      completedDeliverables,
      overallProgress,
      deliverableProgress,
    };
  }, [project.deliverables]);

  const {
    deliverables, allTasks, allPlusTasks,
    completedTasks, completedPlusTasks,
    completedDeliverables, overallProgress,
    deliverableProgress
  } = metrics;

  if (deliverables.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-border bg-card p-8 text-center space-y-2">
        <TrendingUp className="h-10 w-10 mx-auto text-muted-foreground/40" />
        <p className="text-sm text-muted-foreground">No deliverables yet. Add deliverables to track progress.</p>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-border bg-card shadow-sm overflow-hidden">
      {/* Section Header */}
      <div className="px-6 py-4 border-b border-border bg-muted/30">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-lg font-bold text-foreground">Project Progress</h3>
            <p className="text-sm text-muted-foreground">Real-time tracking of deliverables and tasks</p>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-3xl font-bold text-primary">{overallProgress}%</span>
            <span className="text-xs text-muted-foreground">Overall</span>
          </div>
        </div>
      </div>

      <div className="p-6 space-y-6">
        {/* Circular progress per deliverable */}
        <div className="flex flex-wrap items-start justify-center gap-6 md:gap-8">
          {deliverableProgress.map((d) => (
            <CircularProgress
              key={d.id}
              value={d.pct}
              color={d.color}
              label={d.name}
            />
          ))}
        </div>

        {/* Counters */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <CounterCard
            icon={<ListChecks className="h-4 w-4 text-blue-600 dark:text-blue-400" />}
            label="Tasks Completed"
            completed={completedTasks.length}
            total={allTasks.length}
            color="#3B82F6"
          />
          <CounterCard
            icon={<Sparkles className="h-4 w-4 text-purple-600 dark:text-purple-400" />}
            label="Tasks Plus Completed"
            completed={completedPlusTasks.length}
            total={allPlusTasks.length}
            color="#A855F7"
          />
          <CounterCard
            icon={<Layers className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />}
            label="Deliverables Completed"
            completed={completedDeliverables.length}
            total={deliverables.length}
            color="#22C55E"
          />
        </div>

        {/* Per-deliverable detail bars */}
        <div className="space-y-3">
          <h4 className="text-sm font-semibold text-muted-foreground">Deliverable Breakdown</h4>
          {deliverableProgress.map((d) => (
            <div key={d.id} className="flex items-center gap-3">
              <div className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: d.color }} />
              <span className="text-sm font-medium min-w-[140px] truncate">{d.name}</span>
              {d.due_date && (
                <span className="text-[10px] text-muted-foreground flex items-center gap-0.5 shrink-0">
                  <CalendarIcon className="h-3 w-3" /> {format(new Date(d.due_date), 'MMM dd')}
                </span>
              )}
              <div className="flex-1">
                <div className="h-3 w-full bg-muted rounded-full overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-700 ease-out"
                    style={{ width: `${d.pct}%`, backgroundColor: d.color }}
                  />
                </div>
              </div>
              <span className="text-xs font-semibold text-muted-foreground w-16 text-right">
                {d.completed}/{d.total}
              </span>
              <Badge variant="outline" className="text-[10px] w-12 justify-center">{d.pct}%</Badge>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
