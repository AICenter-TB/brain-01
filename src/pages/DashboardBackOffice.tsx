import { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { FileText, Users, Calendar, TrendingUp, Plus, Bot, Database, Settings } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import { supabase } from "@/integrations/supabase/client";
import { Skeleton } from "@/components/ui/skeleton";
import { PredictiveDashboard } from "@/components/PredictiveDashboard";
import { PageBreadcrumb } from "@/components/PageBreadcrumb";
import { useSystemPermissions } from "@/hooks/useSystemPermissions";
import { entityApi, isSecureModeEnabled } from "@/lib/secureClient";

export default function DashboardBackOffice() {
  const navigate = useNavigate();
  const { canAccessAdminPanel } = useSystemPermissions();

  // Fetch dashboard data
  const { data: dashboardData, isLoading } = useQuery({
    queryKey: ['backoffice-dashboard'],
    queryFn: async () => {
      if (isSecureModeEnabled()) {
        // Use secure API for stats
        const [statsResult, projectsResult, stagesResult, agentDocsResult] = await Promise.all([
          entityApi.settings.getDashboardStats(),
          entityApi.projects.list(),
          // For stages and agent docs, we'll use the existing hook pattern
          supabase.from('project_stages')
            .select(`*, projects!inner(nome)`)
            .gte('fim_previsto', new Date().toISOString().split('T')[0])
            .order('fim_previsto', { ascending: true })
            .limit(4),
          supabase.from('agent_documents')
            .select('created_at')
            .gte('created_at', new Date(Date.now() - 6 * 30 * 24 * 60 * 60 * 1000).toISOString())
        ]);

        return {
          stats: statsResult.data?.stats || { totalUsers: 0, activeAgents: 0, totalProjects: 0 },
          projects: projectsResult.data || [],
          stages: stagesResult.data || [],
          agentDocuments: agentDocsResult.data || []
        };
      } else {
        // Fallback to direct Supabase calls
        const [projectsResult, docsResult, agentDocsResult, usersResult, stagesResult, agentDocsChartResult] = await Promise.all([
          supabase.from('projects').select('*').order('created_at', { ascending: false }),
          supabase.from('documents').select('id'),
          supabase.from('agent_documents').select('id'),
          supabase.from('profiles').select('id'),
          supabase.from('project_stages')
            .select(`*, projects!inner(nome)`)
            .gte('fim_previsto', new Date().toISOString().split('T')[0])
            .order('fim_previsto', { ascending: true })
            .limit(4),
          supabase.from('agent_documents')
            .select('created_at')
            .gte('created_at', new Date(Date.now() - 6 * 30 * 24 * 60 * 60 * 1000).toISOString())
        ]);

        const totalDocs = (docsResult.data?.length || 0) + (agentDocsResult.data?.length || 0);

        return {
          stats: {
            totalUsers: usersResult.data?.length || 0,
            totalProjects: projectsResult.data?.length || 0,
            totalDocuments: totalDocs
          },
          projects: projectsResult.data || [],
          stages: stagesResult.data || [],
          agentDocuments: agentDocsChartResult.data || []
        };
      }
    }
  });

  const projects = dashboardData?.projects || [];
  const projectStages = dashboardData?.stages || [];
  const agentDocuments = dashboardData?.agentDocuments || [];
  const stats = dashboardData?.stats || {};

  // Calculate projects status data
  const projectsData = useMemo(() => {
    if (!projects.length) return [
      { label: "Active", value: 0, color: "bg-green-500" },
      { label: "Draft", value: 0, color: "bg-primary" },
      { label: "Completed", value: 0, color: "bg-blue-500" },
    ];

    const active = projects.filter((p: any) => p.status === 'active').length;
    const draft = projects.filter((p: any) => p.status === 'draft').length;
    const completed = projects.filter((p: any) => p.status === 'completed').length;

    return [
      { label: "Active", value: active, color: "bg-green-500" },
      { label: "Draft", value: draft, color: "bg-primary" },
      { label: "Completed", value: completed, color: "bg-blue-500" },
    ];
  }, [projects]);

  // Calculate deadlines data
  const deadlinesData = useMemo(() => {
    if (!projectStages.length) return [];

    return projectStages.map((stage: any) => {
      const endDate = new Date(stage.fim_previsto);
      const startDate = new Date(stage.inicio);
      const today = new Date();
      
      const totalDuration = endDate.getTime() - startDate.getTime();
      const elapsed = today.getTime() - startDate.getTime();
      const progress = Math.min(Math.max((elapsed / totalDuration) * 100, 0), 100);
      
      const daysRemaining = Math.ceil((endDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));

      return {
        project: stage.projects?.nome || 'Project',
        progress: Math.round(progress),
        days: daysRemaining > 0 ? daysRemaining : 0
      };
    });
  }, [projectStages]);

  // Calculate agent usage chart data
  const agentUsageData = useMemo(() => {
    if (!agentDocuments.length) return [];

    const monthNames = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
    const monthCounts: { [key: string]: number } = {};

    agentDocuments.forEach((doc: any) => {
      const date = new Date(doc.created_at);
      const monthKey = `${date.getFullYear()}-${date.getMonth()}`;
      monthCounts[monthKey] = (monthCounts[monthKey] || 0) + 1;
    });

    const last6Months = [];
    const today = new Date();
    
    for (let i = 5; i >= 0; i--) {
      const date = new Date(today.getFullYear(), today.getMonth() - i, 1);
      const monthKey = `${date.getFullYear()}-${date.getMonth()}`;
      const monthName = monthNames[date.getMonth()];
      
      last6Months.push({
        name: monthName,
        usage: monthCounts[monthKey] || 0
      });
    }

    return last6Months;
  }, [agentDocuments]);

  // Active projects count
  const activeProjectsCount = projects.filter((p: any) => p.status === 'active').length;

  return (
    <div className="min-h-full bg-background">
      <main className="container mx-auto px-4 py-8 space-y-8">
        <PageBreadcrumb items={[{ label: "Backoffice" }]} />
        
        {/* Header Section */}
        <div className="text-center space-y-4">
          <h1 className="whitespace-nowrap leading-tight tracking-tight text-foreground text-[clamp(20px,4.5vw,52px)] sm:text-[clamp(24px,4.5vw,56px)] font-bold mb-6">
            Welcome to Backoffice
          </h1>
          <p className="text-xl text-muted-foreground max-w-3xl mx-auto text-center leading-relaxed">
            Centralize and manage all aspects of your AI projects with efficiency and precision
          </p>
        </div>

        {/* Tabs for different dashboard views */}
        <Tabs defaultValue="overview" className="space-y-6">
          <TabsList className="grid w-full max-w-md mx-auto grid-cols-2">
            <TabsTrigger value="overview">Overview</TabsTrigger>
            <TabsTrigger value="predictive">Predictive Analytics</TabsTrigger>
          </TabsList>

          <TabsContent value="overview" className="space-y-8">
            {/* Main Cards Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Projects Card */}
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <FileText className="h-5 w-5" />
                    Projects Status
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-6">
                  {isLoading ? (
                    <div className="space-y-4">
                      {[1, 2, 3].map((i) => (
                        <Skeleton key={i} className="h-6 w-full" />
                      ))}
                    </div>
                  ) : (
                    <>
                      <div className="space-y-4">
                        {projectsData.map((item, index) => (
                          <div key={index} className="flex items-center justify-between">
                            <div className="flex items-center gap-3">
                              <div className={`w-3 h-3 rounded-full ${item.color}`} />
                              <span className="text-sm text-muted-foreground">{item.label}</span>
                            </div>
                            <span className="font-semibold">{item.value}</span>
                          </div>
                        ))}
                      </div>
                      <Button 
                        className="w-full bg-primary text-primary-foreground hover:bg-primary/90"
                        onClick={() => navigate('/projects')}
                      >
                        <Plus className="h-4 w-4 mr-2" />
                        View All Projects
                      </Button>
                    </>
                  )}
                </CardContent>
              </Card>

              {/* Deadlines Card */}
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Calendar className="h-5 w-5" />
                    Deadlines
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  {isLoading ? (
                    <div className="space-y-4">
                      {[1, 2, 3, 4].map((i) => (
                        <Skeleton key={i} className="h-10 w-full" />
                      ))}
                    </div>
                  ) : deadlinesData.length > 0 ? (
                    deadlinesData.map((project, index) => (
                      <div key={index} className="space-y-2">
                        <div className="flex justify-between items-center">
                          <span className="text-sm font-medium">{project.project}</span>
                          <span className="text-xs text-muted-foreground">{project.days} days</span>
                        </div>
                        <Progress value={project.progress} className="h-2" />
                      </div>
                    ))
                  ) : (
                    <p className="text-sm text-muted-foreground text-center py-4">
                      No upcoming deadlines
                    </p>
                  )}
                </CardContent>
              </Card>

              {/* Agent Usage Chart */}
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <TrendingUp className="h-5 w-5" />
                    Agent Activity
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  {isLoading ? (
                    <Skeleton className="h-[200px] w-full" />
                  ) : (
                    <ResponsiveContainer width="100%" height={200}>
                      <BarChart data={agentUsageData}>
                        <CartesianGrid strokeDasharray="3 3" className="opacity-30" />
                        <XAxis 
                          dataKey="name" 
                          fontSize={12}
                          tickLine={false}
                          axisLine={false}
                        />
                        <YAxis hide />
                        <Tooltip 
                          contentStyle={{
                            backgroundColor: 'hsl(var(--background))',
                            border: '1px solid hsl(var(--border))',
                            borderRadius: '6px',
                          }}
                        />
                        <Bar 
                          dataKey="usage" 
                          fill="hsl(var(--primary))"
                          radius={[4, 4, 0, 0]}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  )}
                </CardContent>
              </Card>
            </div>

            {/* Quick Info Section */}
            <div className="mt-6">
              <h2 className="text-2xl font-semibold mb-6">Quick Info</h2>
              <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
                {[
                  { 
                    title: "Active Projects", 
                    value: isLoading ? "..." : activeProjectsCount.toString(), 
                    icon: Bot, 
                    iconColor: "text-rose-700" 
                  },
                  { 
                    title: "Total Projects", 
                    value: isLoading ? "..." : projects.length.toString(), 
                    icon: FileText, 
                    iconColor: "text-violet-700" 
                  },
                  { 
                    title: "Documents", 
                    value: isLoading ? "..." : (stats.totalDocuments || 0).toString(), 
                    icon: Database, 
                    iconColor: "text-indigo-700" 
                  },
                  { 
                    title: "Users", 
                    value: isLoading ? "..." : (stats.totalUsers || 0).toString(), 
                    icon: Users, 
                    iconColor: "text-fuchsia-700" 
                  },
                ].map((item, index) => {
                  const borderColors = [
                    'border-l-violet-500',
                    'border-l-fuchsia-500', 
                    'border-l-cyan-500',
                    'border-l-rose-500'
                  ];
                  return (
                    <div 
                      key={index}
                      className={`rounded-lg bg-card border-l-4 ${borderColors[index]} border-y border-r border-border shadow-sm p-6 flex flex-col items-center justify-center gap-3 min-h-[160px] text-center transition hover:shadow-md`}
                    >
                      {isLoading ? (
                        <>
                          <Skeleton className="h-10 w-10 rounded-xl" />
                          <Skeleton className="h-8 w-16" />
                          <Skeleton className="h-4 w-24" />
                        </>
                      ) : (
                        <>
                          <div className={`h-12 w-12 rounded-xl grid place-items-center ${item.iconColor} bg-primary/10`}>
                            <item.icon className="h-6 w-6" />
                          </div>
                          <p className="text-3xl font-bold text-card-foreground">{item.value}</p>
                          <p className="text-sm text-muted-foreground">{item.title}</p>
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Quick Access Section */}
            <div className="mt-6">
              <h2 className="text-2xl font-semibold mb-6">Quick Access</h2>
              <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
                {[
                  { 
                    title: "Marketing Agent", 
                    description: "Create tasks Marketing", 
                    icon: Bot, 
                    iconBg: "bg-rose-100", 
                    iconColor: "text-rose-700",
                    route: "/projects/new",
                    show: true
                  },
                  { 
                    title: "Knowledge Management", 
                    description: "Organize information", 
                    icon: Database, 
                    iconBg: "bg-violet-100", 
                    iconColor: "text-violet-700",
                    route: "/conhecimento",
                    show: true
                  },
                  { 
                    title: "Admin Panel", 
                    description: "System settings", 
                    icon: Settings, 
                    iconBg: "bg-indigo-100", 
                    iconColor: "text-indigo-700",
                    route: "/admin",
                    show: canAccessAdminPanel
                  },
                ].filter(item => item.show).map((item, index) => (
                  <div 
                    key={index}
                    role="button"
                    aria-label={item.title}
                    tabIndex={0}
                    onClick={() => navigate(item.route)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        navigate(item.route);
                      }
                    }}
                    className="rounded-2xl bg-card border border-border shadow-sm p-6 flex flex-col items-center justify-center gap-3 min-h-[160px] text-center cursor-pointer group transition hover:shadow-md hover:border-primary/30 hover:-translate-y-0.5 hover:shadow-lg focus:outline-none focus:ring-2 focus:ring-primary"
                  >
                    <div className={`h-10 w-10 rounded-xl grid place-items-center ${item.iconBg} ${item.iconColor}`}>
                      <item.icon className="h-5 w-5" />
                    </div>
                    <h3 className="text-lg font-semibold text-card-foreground">{item.title}</h3>
                    <p className="text-sm text-muted-foreground">{item.description}</p>
                  </div>
                ))}
              </div>
            </div>
          </TabsContent>

          <TabsContent value="predictive">
            <PredictiveDashboard />
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
}
