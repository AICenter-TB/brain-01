import React, { useMemo } from "react";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Sparkles, Target, TrendingUp, CheckCircle2, Clock } from "lucide-react";
import type { ProjectTask } from "@/hooks/useProjectDetails";

interface TasksPlusOverviewProps {
  allTasks: ProjectTask[];
}

export function TasksPlusOverview({ allTasks }: TasksPlusOverviewProps) {
  const plusTasks = useMemo(() => allTasks.filter(t => t.is_plus), [allTasks]);
  const completedPlus = useMemo(() => plusTasks.filter(t => t.status === "completed"), [plusTasks]);
  const inProgressPlus = useMemo(() => plusTasks.filter(t => t.status === "in_progress" || t.status === "validating"), [plusTasks]);
  const pendingPlus = useMemo(() => plusTasks.filter(t => t.status === "pending"), [plusTasks]);

  const progressPercent = plusTasks.length > 0
    ? Math.round((completedPlus.length / plusTasks.length) * 100)
    : 0;

  // Weighted score calculation
  const scoringData = useMemo(() => {
    const scored = plusTasks.filter(t => t.scoring_value != null);
    if (scored.length === 0) return { avg: 0, weighted: 0, count: 0 };

    const totalWeight = scored.reduce((acc, t) => acc + (t.scoring_weight || 1), 0);
    const weightedSum = scored.reduce((acc, t) => acc + (t.scoring_value || 0) * (t.scoring_weight || 1), 0);
    const simpleAvg = scored.reduce((acc, t) => acc + (t.scoring_value || 0), 0) / scored.length;

    return {
      avg: Math.round(simpleAvg),
      weighted: totalWeight > 0 ? Math.round(weightedSum / totalWeight) : 0,
      count: scored.length,
    };
  }, [plusTasks]);

  const scoreColor = useMemo(() => {
    if (scoringData.weighted >= 75) return "text-green-600 dark:text-green-400";
    if (scoringData.weighted >= 40) return "text-yellow-600 dark:text-yellow-400";
    return "text-red-600 dark:text-red-400";
  }, [scoringData.weighted]);

  if (plusTasks.length === 0) return null;

  return (
    <div className="rounded-xl border-2 border-primary/20 bg-gradient-to-br from-primary/5 to-transparent p-4 space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-primary" />
          <h4 className="font-semibold text-sm">Tasks Plus</h4>
          <Badge className="text-[9px] bg-primary/15 text-primary border-primary/30 hover:bg-primary/20">
            {plusTasks.length}
          </Badge>
        </div>
        <div className="flex items-center gap-2">
          <Progress value={progressPercent} className="h-2 w-16" />
          <span className="text-xs font-bold tabular-nums">{progressPercent}%</span>
        </div>
      </div>

      {/* Counters */}
      <div className="grid grid-cols-3 gap-2">
        <div className="rounded-lg bg-card border border-border p-2.5 text-center">
          <div className="flex items-center justify-center gap-1 mb-0.5">
            <CheckCircle2 className="h-3 w-3 text-green-500" />
            <span className="text-lg font-bold tabular-nums">{completedPlus.length}</span>
          </div>
          <p className="text-[9px] text-muted-foreground uppercase tracking-wider">Completed</p>
        </div>
        <div className="rounded-lg bg-card border border-border p-2.5 text-center">
          <div className="flex items-center justify-center gap-1 mb-0.5">
            <TrendingUp className="h-3 w-3 text-primary" />
            <span className="text-lg font-bold tabular-nums">{inProgressPlus.length}</span>
          </div>
          <p className="text-[9px] text-muted-foreground uppercase tracking-wider">In Progress</p>
        </div>
        <div className="rounded-lg bg-card border border-border p-2.5 text-center">
          <div className="flex items-center justify-center gap-1 mb-0.5">
            <Clock className="h-3 w-3 text-muted-foreground" />
            <span className="text-lg font-bold tabular-nums">{pendingPlus.length}</span>
          </div>
          <p className="text-[9px] text-muted-foreground uppercase tracking-wider">Pending</p>
        </div>
      </div>

      {/* Scoring Engine */}
      {scoringData.count > 0 && (
        <div className="rounded-lg border border-border bg-card p-3">
          <div className="flex items-center gap-1.5 mb-2">
            <Target className="h-3 w-3 text-primary" />
            <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Scoring Engine</span>
          </div>
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[10px] text-muted-foreground">Weighted Score</p>
              <p className={`text-2xl font-bold tabular-nums ${scoreColor}`}>
                {scoringData.weighted}
                <span className="text-xs text-muted-foreground font-normal">/100</span>
              </p>
            </div>
            <div className="text-right">
              <p className="text-[10px] text-muted-foreground">Avg Score</p>
              <p className="text-sm font-semibold tabular-nums">{scoringData.avg}</p>
            </div>
            <div className="text-right">
              <p className="text-[10px] text-muted-foreground">Scored</p>
              <p className="text-sm font-semibold tabular-nums">{scoringData.count}/{plusTasks.length}</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
