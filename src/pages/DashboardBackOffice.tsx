import { useMemo, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  FileText, Users, TrendingUp, Plus, Bot, Database, Settings,
  Sparkles, BarChart3, AlertTriangle, ArrowUpRight, Activity,
  FolderKanban, Clock
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, PieChart, Pie, Cell, Legend
} from "recharts";
import { Skeleton } from "@/components/ui/skeleton";
import { PredictiveDashboard } from "@/components/PredictiveDashboard";
import { KnowledgeChat } from "@/components/backoffice/KnowledgeChat";
import { PageBreadcrumb } from "@/components/PageBreadcrumb";
import { useSystemPermissions } from "@/hooks/useSystemPermissions";
import { entityApi } from "@/lib/secureClient";
import { toast } from "sonner";
import { format, differenceInDays, subMonths, startOfMonth, isAfter, isBefore } from "date-fns";
import { useSecureAuth } from "@/hooks/useSecureAuth";
import { useBackofficeTelemetry } from "@/hooks/useBackofficeTelemetry";

// ─── Metric Card ───────────────────────────────────────────────
interface MetricCardProps {
  title: string;
  value: string | number;
  description: string;
  icon: React.ElementType;
  loading?: boolean;
  variant?: "default" | "danger";
  badge?: string;
}

function MetricCard({ title, value, description, icon: Icon, loading, variant = "default", badge }: MetricCardProps) {
  if (loading) {
    return (
      <Card>
        <CardContent className="p-6 space-y-3">
          <div className="flex items-center justify-between">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-8 w-8 rounded-lg" />
          </div>
          <Skeleton className="h-8 w-20" />
          <Skeleton className="h-3 w-32" />
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className={variant === "danger" ? "border-destructive/30" : ""}>
      <CardContent className="p-6">
        <div className="flex items-center justify-between mb-3">
          <span className="text-sm font-medium text-muted-foreground">{title}</span>
          <div className={`h-9 w-9 rounded-lg grid place-items-center ${
            variant === "danger" ? "bg-destructive/10 text-destructive" : "bg-primary/10 text-primary"
          }`}>
            <Icon className="h-4 w-4" />
          </div>
        </div>
        <div className="flex items-end gap-2">
          <p className={`text-3xl font-bold ${variant === "danger" ? "text-destructive" : "text-foreground"}`}>
            {value}
          </p>
          {badge && (
            <Badge variant={badge.startsWith("+") ? "default" : "secondary"} className="text-xs mb-1">
              {badge}
            </Badge>
          )}
        </div>
        <p className="text-xs text-muted-foreground mt-1">{description}</p>
      </CardContent>
    </Card>
  );
}

// ─── Risk Badge ────────────────────────────────────────────────
function RiskBadge({ level }: { level: "high" | "medium" | "low" }) {
  const config = {
    high: { label: "High Risk", className: "bg-destructive/10 text-destructive border-destructive/20" },
    medium: { label: "Medium", className: "bg-yellow-500/10 text-yellow-700 dark:text-yellow-400 border-yellow-500/20" },
    low: { label: "Low", className: "bg-green-500/10 text-green-700 dark:text-green-400 border-green-500/20" },
  };
  const c = config[level];
  return <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium ${c.className}`}>{c.label}</span>;
}

// ─── Helper: compute risk level ────────────────────────────────
function computeRisk(project: any): { level: "high" | "medium" | "low"; daysRemaining: number; progress: number } | null {
  const endDate = project.data_fim ? new Date(project.data_fim) : null;
  const now = new Date();
  const progress = typeof project.progress_percentage === "number" ? project.progress_percentage : 0;

  if (!endDate) return null;

  const daysRemaining = differenceInDays(endDate, now);

  if (daysRemaining < 0 || (progress < 10 && daysRemaining < 30)) {
    return { level: "high", daysRemaining: Math.max(daysRemaining, 0), progress };
  }
  if (progress < 30 && daysRemaining < 60) {
    return { level: "medium", daysRemaining, progress };
  }
  return null;
}

// ─── Donut chart colors ────────────────────────────────────────
const STATUS_COLORS: Record<string, string> = {
  active: "hsl(142, 71%, 45%)",
  draft: "hsl(var(--muted-foreground))",
  completed: "hsl(var(--primary))",
};

// ═══════════════════════════════════════════════════════════════
export default function DashboardBackOffice() {
  const navigate = useNavigate();
  const { canAccessBackoffice, canAccessAdminPanel, loading: permLoading } = useSystemPermissions();
  const { user, userProfile } = useSecureAuth();
  const { trackPageView, trackCreateProjectClick, trackShortcutClick, trackTabChange } = useBackofficeTelemetry(
    user?.id || null,
    userProfile?.email || user?.email || null
  );

  // Track page view on mount
  useEffect(() => {
    trackPageView();
  }, [trackPageView]);

  useEffect(() => {
    if (!permLoading && !canAccessBackoffice) {
      toast.error("Access denied. Contact your administrator.");
      navigate("/", { replace: true });
    }
  }, [permLoading, canAccessBackoffice, navigate]);

  // ── Data fetch ──
  const { data: dashboardData, isLoading } = useQuery({
    queryKey: ["backoffice-dashboard"],
    queryFn: async () => {
      const [statsResult, projectsResult] = await Promise.all([
        entityApi.settings.getDashboardStats(),
        entityApi.projects.list(),
      ]);
      const projects = (projectsResult.data as any[]) || [];
      return {
        stats: statsResult.data?.stats || { totalUsers: 0, activeAgents: 0, totalProjects: 0, totalDocuments: 0 },
        projects,
      };
    },
    staleTime: 5 * 60 * 1000,
  });

  const projects = dashboardData?.projects || [];

  // ── Computed metrics ──
  const activeCount = useMemo(() => projects.filter((p: any) => p.status === "active").length, [projects]);
  const completedCount = useMemo(() => projects.filter((p: any) => p.status === "completed").length, [projects]);
  const draftCount = useMemo(() => projects.filter((p: any) => p.status === "draft").length, [projects]);

  const activeLastMonth = useMemo(() => {
    const lastMonthStart = startOfMonth(subMonths(new Date(), 1));
    const thisMonthStart = startOfMonth(new Date());
    return projects.filter((p: any) => {
      const d = new Date(p.created_at);
      return p.status === "active" && isAfter(d, lastMonthStart) && isBefore(d, thisMonthStart);
    }).length;
  }, [projects]);

  const avgProgress = useMemo(() => {
    const withProgress = projects.filter((p: any) => typeof p.progress_percentage === "number");
    if (!withProgress.length) return 0;
    const sum = withProgress.reduce((acc: number, p: any) => acc + (p.progress_percentage || 0), 0);
    return Math.round(sum / withProgress.length);
  }, [projects]);

  // ── At-risk projects ──
  const riskyProjects = useMemo(() => {
    return projects
      .map((p: any) => ({ ...p, risk: computeRisk(p) }))
      .filter((p: any) => p.risk !== null)
      .sort((a: any, b: any) => {
        const order = { high: 0, medium: 1, low: 2 };
        return (order[a.risk.level as keyof typeof order] ?? 3) - (order[b.risk.level as keyof typeof order] ?? 3);
      })
      .slice(0, 5);
  }, [projects]);

  // ── Trend chart data (last 6 months) ──
  const trendData = useMemo(() => {
    const months: { name: string; started: number; completed: number }[] = [];
    const now = new Date();
    for (let i = 5; i >= 0; i--) {
      const d = subMonths(now, i);
      const mStart = startOfMonth(d);
      const mEnd = startOfMonth(subMonths(now, i - 1));
      const monthLabel = format(d, "MMM");
      const started = projects.filter((p: any) => {
        const cd = new Date(p.created_at);
        return isAfter(cd, mStart) && isBefore(cd, mEnd);
      }).length;
      const completed = projects.filter((p: any) => {
        if (p.status !== "completed") return false;
        const ud = new Date(p.updated_at || p.created_at);
        return isAfter(ud, mStart) && isBefore(ud, mEnd);
      }).length;
      months.push({ name: monthLabel, started, completed });
    }

    // Simple linear forecast for 2 months
    const n = months.length;
    if (n >= 2) {
      const avgStartedGrowth = (months[n - 1].started - months[0].started) / (n - 1);
      const avgCompGrowth = (months[n - 1].completed - months[0].completed) / (n - 1);
      for (let f = 1; f <= 2; f++) {
        const fd = subMonths(now, -f);
        months.push({
          name: format(fd, "MMM"),
          started: Math.max(0, Math.round(months[n - 1].started + avgStartedGrowth * f)),
          completed: Math.max(0, Math.round(months[n - 1].completed + avgCompGrowth * f)),
        });
      }
    }
    return months;
  }, [projects]);

  // ── Donut data ──
  const donutData = useMemo(() => [
    { name: "Active", value: activeCount, color: STATUS_COLORS.active },
    { name: "Draft", value: draftCount, color: STATUS_COLORS.draft },
    { name: "Completed", value: completedCount, color: STATUS_COLORS.completed },
  ], [activeCount, draftCount, completedCount]);

  // ── Shortcuts ──
  const shortcuts = useMemo(() => [
    { title: "Marketing Agent", description: "Create marketing tasks", icon: Bot, route: "/marketing", show: true },
    { title: "Knowledge Management", description: "Organize information", icon: Database, route: "/conhecimento", show: true },
    { title: "Admin Panel", description: "System settings", icon: Settings, route: "/admin", show: canAccessAdminPanel },
  ].filter(s => s.show), [canAccessAdminPanel]);

  const activeDiff = activeCount - activeLastMonth;
  const activeBadge = activeDiff > 0 ? `+${activeDiff} vs last month` : activeDiff < 0 ? `${activeDiff} vs last month` : undefined;

  // ═══════════════════════════════════════════════════════════
  return (
    <div className="min-h-full bg-background">
      <main className="container mx-auto px-4 py-8 space-y-6">
        <PageBreadcrumb items={[{ label: "BackOffice" }]} />

        {/* ── Header ── */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold text-foreground">BackOffice</h1>
            <p className="text-muted-foreground mt-1">Monitor your AI projects, track progress, and manage risks</p>
          </div>
          <Button onClick={() => { trackCreateProjectClick(); navigate("/projects/new"); }} className="w-full sm:w-auto">
            <Plus className="h-4 w-4 mr-2" />
            Create Project
          </Button>
        </div>

        {/* ── Tabs ── */}
        <Tabs defaultValue="overview" className="space-y-6" onValueChange={(val) => trackTabChange(val)}>
          <TabsList className="w-auto">
            <TabsTrigger value="overview" className="flex items-center gap-1.5">
              <BarChart3 className="h-3.5 w-3.5" />
              Overview
            </TabsTrigger>
            <TabsTrigger value="knowledge" className="flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5" />
              Knowledge
            </TabsTrigger>
            <TabsTrigger value="predictive" className="flex items-center gap-1.5">
              <TrendingUp className="h-3.5 w-3.5" />
              Predictive
            </TabsTrigger>
          </TabsList>

          {/* ════════════ OVERVIEW TAB ════════════ */}
          <TabsContent value="overview" className="space-y-6">

            {/* ── Metric Cards ── */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <MetricCard
                title="Total Projects"
                value={projects.length}
                description="All time"
                icon={FolderKanban}
                loading={isLoading}
              />
              <MetricCard
                title="Active Projects"
                value={activeCount}
                description="Currently in progress"
                icon={Activity}
                loading={isLoading}
                badge={activeBadge}
              />
              <MetricCard
                title="Avg Progress"
                value={`${avgProgress}%`}
                description="Across all projects"
                icon={TrendingUp}
                loading={isLoading}
              />
              <MetricCard
                title="At Risk"
                value={riskyProjects.length}
                description="Require attention"
                icon={AlertTriangle}
                loading={isLoading}
                variant={riskyProjects.length > 0 ? "danger" : "default"}
              />
            </div>

            {/* ── Projects Requiring Attention ── */}
            <Card>
              <CardHeader className="pb-3">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="h-5 w-5 text-destructive" />
                  <CardTitle className="text-lg">Projects Requiring Attention</CardTitle>
                  {riskyProjects.length > 0 && (
                    <Badge variant="destructive" className="text-xs">{riskyProjects.length}</Badge>
                  )}
                </div>
              </CardHeader>
              <CardContent>
                {isLoading ? (
                  <div className="space-y-4">
                    {[1, 2, 3].map(i => (
                      <div key={i} className="flex items-center gap-4">
                        <Skeleton className="h-4 flex-1" />
                        <Skeleton className="h-4 w-20" />
                        <Skeleton className="h-5 w-16 rounded-full" />
                      </div>
                    ))}
                  </div>
                ) : riskyProjects.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-8 text-center text-muted-foreground">
                    <AlertTriangle className="h-8 w-8 mb-2 opacity-30" />
                    <p className="text-sm">No projects at risk</p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {riskyProjects.map((p: any) => (
                      <div
                        key={p.id}
                        className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4 p-3 rounded-lg bg-muted/50 hover:bg-muted transition-colors cursor-pointer"
                        onClick={() => navigate(`/projects/${p.id}`)}
                        role="button"
                        tabIndex={0}
                        onKeyDown={e => { if (e.key === "Enter") navigate(`/projects/${p.id}`); }}
                      >
                        <span className="font-medium text-sm flex-1 truncate">{p.nome || p.name || "Untitled"}</span>
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-24">
                            <Progress value={p.risk.progress} className="h-2" />
                          </div>
                          <span className="text-xs text-muted-foreground whitespace-nowrap">
                            {p.risk.progress}%
                          </span>
                          {p.data_fim && (
                            <span className="text-xs text-muted-foreground whitespace-nowrap flex items-center gap-1">
                              <Clock className="h-3 w-3" />
                              {format(new Date(p.data_fim), "dd/MM/yyyy")}
                            </span>
                          )}
                          <RiskBadge level={p.risk.level} />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            {/* ── Charts Row ── */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Line chart – 2/3 */}
              <Card className="lg:col-span-2">
                <CardHeader>
                  <CardTitle className="text-lg">Project Trends & Predictions</CardTitle>
                  <CardDescription>Projects started vs completed per month</CardDescription>
                </CardHeader>
                <CardContent>
                  {isLoading ? (
                    <Skeleton className="h-[260px] w-full" />
                  ) : (
                    <ResponsiveContainer width="100%" height={260}>
                      <LineChart data={trendData}>
                        <CartesianGrid strokeDasharray="3 3" className="opacity-30" />
                        <XAxis dataKey="name" fontSize={12} tickLine={false} axisLine={false} />
                        <YAxis fontSize={12} tickLine={false} axisLine={false} allowDecimals={false} />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: "hsl(var(--background))",
                            border: "1px solid hsl(var(--border))",
                            borderRadius: "8px",
                            fontSize: "12px",
                          }}
                        />
                        <Line
                          type="monotone"
                          dataKey="started"
                          stroke="hsl(var(--primary))"
                          strokeWidth={2}
                          dot={{ r: 3 }}
                          name="Started"
                        />
                        <Line
                          type="monotone"
                          dataKey="completed"
                          stroke="hsl(142, 71%, 45%)"
                          strokeWidth={2}
                          dot={{ r: 3 }}
                          name="Completed"
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  )}
                </CardContent>
              </Card>

              {/* Donut chart – 1/3 */}
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">Status Distribution</CardTitle>
                  <CardDescription>Current project statuses</CardDescription>
                </CardHeader>
                <CardContent className="flex items-center justify-center">
                  {isLoading ? (
                    <Skeleton className="h-[220px] w-[220px] rounded-full" />
                  ) : (
                    <ResponsiveContainer width="100%" height={260}>
                      <PieChart>
                        <Pie
                          data={donutData}
                          innerRadius={60}
                          outerRadius={90}
                          dataKey="value"
                          paddingAngle={3}
                          stroke="none"
                        >
                          {donutData.map((entry, idx) => (
                            <Cell key={idx} fill={entry.color} />
                          ))}
                        </Pie>
                        <Tooltip
                          contentStyle={{
                            backgroundColor: "hsl(var(--background))",
                            border: "1px solid hsl(var(--border))",
                            borderRadius: "8px",
                            fontSize: "12px",
                          }}
                        />
                        <Legend
                          verticalAlign="bottom"
                          iconType="circle"
                          iconSize={8}
                          formatter={(value: string) => (
                            <span className="text-xs text-muted-foreground">{value}</span>
                          )}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                  )}
                </CardContent>
              </Card>
            </div>

            {/* ── Bottom Row: Shortcuts + Activity ── */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Shortcuts */}
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">Quick Access</CardTitle>
                  <CardDescription>Navigate to key areas</CardDescription>
                </CardHeader>
                <CardContent className="space-y-2">
                  {shortcuts.map((item, idx) => (
                    <div
                      key={idx}
                      role="button"
                      tabIndex={0}
                      aria-label={item.title}
                      onClick={() => { trackShortcutClick(item.title); navigate(item.route); }}
                      onKeyDown={e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); trackShortcutClick(item.title); navigate(item.route); } }}
                      className="flex items-center gap-3 p-3 rounded-lg hover:bg-muted transition-colors cursor-pointer group"
                    >
                      <div className="h-9 w-9 rounded-lg grid place-items-center bg-primary/10 text-primary shrink-0">
                        <item.icon className="h-4 w-4" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-foreground">{item.title}</p>
                        <p className="text-xs text-muted-foreground">{item.description}</p>
                      </div>
                      <ArrowUpRight className="h-4 w-4 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity" />
                    </div>
                  ))}
                </CardContent>
              </Card>

              {/* AI Agent Activity */}
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">AI Agent Activity</CardTitle>
                  <CardDescription>Recent actions by AI agents across projects</CardDescription>
                </CardHeader>
                <CardContent>
                  <AgentActivityFeed />
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          <TabsContent value="knowledge">
            <KnowledgeChat />
          </TabsContent>

          <TabsContent value="predictive">
            <PredictiveDashboard />
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
}

// ─── Agent Activity Feed ───────────────────────────────────────
function AgentActivityFeed() {
  const { data, isLoading } = useQuery({
    queryKey: ["backoffice-agent-activity"],
    queryFn: async () => {
      return [] as any[];
    },
    staleTime: 5 * 60 * 1000,
  });

  if (isLoading) {
    return (
      <div className="space-y-3">
        {[1, 2, 3, 4].map(i => (
          <div key={i} className="flex items-center gap-3">
            <Skeleton className="h-8 w-8 rounded-full" />
            <div className="flex-1 space-y-1">
              <Skeleton className="h-3 w-3/4" />
              <Skeleton className="h-3 w-1/2" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (!data?.length) {
    return (
      <div className="flex flex-col items-center justify-center py-8 text-center text-muted-foreground">
        <Bot className="h-8 w-8 mb-2 opacity-30" />
        <p className="text-sm">No recent agent activity</p>
        <p className="text-xs mt-1">Activity will appear here as agents perform tasks</p>
      </div>
    );
  }

  return (
    <div className="space-y-3 max-h-[300px] overflow-y-auto scrollbar-thin">
      {data.map((doc: any) => (
        <div key={doc.id} className="flex items-start gap-3 p-2 rounded-lg hover:bg-muted/50 transition-colors">
          <div className="h-8 w-8 rounded-full bg-primary/10 text-primary grid place-items-center shrink-0 mt-0.5">
            <Bot className="h-4 w-4" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium text-foreground truncate">{doc.title}</p>
            <p className="text-xs text-muted-foreground">
              {doc.document_type || "Document"} • {format(new Date(doc.created_at), "dd/MM HH:mm")}
            </p>
          </div>
        </div>
      ))}
    </div>
  );
}
