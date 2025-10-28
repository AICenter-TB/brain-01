import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useAuth } from "@/hooks/useAuth";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { AlertTriangle, TrendingUp, CheckCircle2, Clock } from "lucide-react";
import { Line, Pie } from "recharts";
import { ChartContainer, ChartTooltip } from "@/components/ui/chart";
import Header from "@/components/Header";

export default function PMDashboard() {
  const { user } = useAuth();

  // Fetch all projects statistics
  const { data: projectsStats } = useQuery({
    queryKey: ['pm-projects-stats'],
    queryFn: async () => {
      const { data: projects } = await supabase
        .from('projects')
        .select('id, nome, status, created_at, updated_at');
      
      const activeProjects = projects?.filter(p => p.status === 'in_progress').length || 0;
      const completedProjects = projects?.filter(p => p.status === 'completed').length || 0;
      const totalProjects = projects?.length || 0;
      const completionRate = totalProjects > 0 ? Math.round((completedProjects / totalProjects) * 100) : 0;

      return {
        activeProjects,
        completedProjects,
        completionRate,
        projects: projects || []
      };
    }
  });

  // Fetch ongoing projects with progress
  const { data: ongoingProjects } = useQuery({
    queryKey: ['pm-ongoing-projects'],
    queryFn: async () => {
      const { data } = await supabase
        .from('projects')
        .select(`
          id,
          nome,
          status,
          created_at,
          project_stages(id, status)
        `)
        .eq('status', 'in_progress')
        .limit(4);

      return data?.map(project => {
        const stages = project.project_stages || [];
        const completedStages = stages.filter((s: any) => s.status === 'completed').length;
        const progress = stages.length > 0 ? Math.round((completedStages / stages.length) * 100) : 0;
        
        return {
          id: project.id,
          name: project.nome || 'Project',
          progress,
          status: progress < 30 ? 'danger' : progress < 70 ? 'warning' : 'success'
        };
      }) || [];
    }
  });

  // Fetch team managers
  const { data: teamManagers } = useQuery({
    queryKey: ['pm-team-managers'],
    queryFn: async () => {
      const { data } = await supabase
        .from('profiles')
        .select('id, display_name, email, foto_perfil')
        .eq('user_type', 'project_manager')
        .limit(6);

      return data || [];
    }
  });

  // Fetch risks and delays (using stage completion requests as proxy)
  const { data: risksAndDelays } = useQuery({
    queryKey: ['pm-risks-delays'],
    queryFn: async () => {
      const { data } = await supabase
        .from('stage_completion_requests')
        .select(`
          id,
          status,
          rejection_reason,
          created_at,
          project_stages(nome),
          projects(nome)
        `)
        .eq('status', 'rejected')
        .order('created_at', { ascending: false })
        .limit(3);

      return data?.map(item => ({
        id: item.id,
        title: (item as any).project_stages?.nome || 'Stage',
        description: item.rejection_reason || 'Needs attention',
        severity: 'medium' as const,
        project: (item as any).projects?.nome || 'Project'
      })) || [];
    }
  });

  const statusData = [
    { name: 'In Progress', value: projectsStats?.activeProjects || 0, fill: 'hsl(var(--chart-1))' },
    { name: 'Completed', value: projectsStats?.completedProjects || 0, fill: 'hsl(var(--chart-2))' },
  ];

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <div className="container mx-auto px-4 py-8">
        <div className="mb-8">
          <h1 className="text-4xl font-bold mb-2">PM/PO Projects Interface</h1>
          <p className="text-muted-foreground">
            This interface aims to provide an overview for project leaders and managers.
          </p>
        </div>

        {/* Stats Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">Active Projects</CardTitle>
              <TrendingUp className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold">{projectsStats?.activeProjects || 0}</div>
              <p className="text-xs text-muted-foreground mt-1">Currently running</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">Completion Rate</CardTitle>
              <CheckCircle2 className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold">{projectsStats?.completionRate || 0}%</div>
              <Progress value={projectsStats?.completionRate || 0} className="mt-2" />
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">Completed Projects</CardTitle>
              <CheckCircle2 className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold">{projectsStats?.completedProjects || 0}</div>
              <p className="text-xs text-muted-foreground mt-1">Total finished</p>
            </CardContent>
          </Card>
        </div>

        {/* Charts Row */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
          <Card>
            <CardHeader>
              <CardTitle>Monthly Progress</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="h-[200px] flex items-center justify-center text-muted-foreground">
                Progress chart will be displayed here
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Project Status</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="h-[200px]">
                <div className="flex items-center justify-center gap-8">
                  <div className="space-y-2">
                    {statusData.map((item, index) => (
                      <div key={index} className="flex items-center gap-2">
                        <div className="w-3 h-3 rounded-full" style={{ backgroundColor: item.fill }}></div>
                        <span className="text-sm">{item.name}: {item.value}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Projects and Team Section */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Ongoing Projects */}
          <Card>
            <CardHeader>
              <CardTitle>Ongoing Projects</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {ongoingProjects?.map((project) => (
                <div key={project.id} className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-medium">{project.name}</span>
                    <Badge variant={
                      project.status === 'danger' ? 'destructive' : 
                      project.status === 'warning' ? 'secondary' : 
                      'default'
                    }>
                      {project.progress}%
                    </Badge>
                  </div>
                  <Progress value={project.progress} />
                </div>
              ))}
              {(!ongoingProjects || ongoingProjects.length === 0) && (
                <p className="text-sm text-muted-foreground">No ongoing projects</p>
              )}
            </CardContent>
          </Card>

          {/* Team and Risks */}
          <div className="space-y-6">
            {/* Team Manager */}
            <Card>
              <CardHeader>
                <CardTitle>Team Managers</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {teamManagers?.map((manager) => (
                  <div key={manager.id} className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <Avatar className="h-8 w-8">
                        <AvatarImage src={manager.foto_perfil || undefined} />
                        <AvatarFallback>
                          {manager.display_name?.slice(0, 2).toUpperCase() || 'PM'}
                        </AvatarFallback>
                      </Avatar>
                      <div>
                        <p className="text-sm font-medium">{manager.display_name || 'Manager'}</p>
                        <p className="text-xs text-muted-foreground">{manager.email}</p>
                      </div>
                    </div>
                    <Badge variant="secondary">Active</Badge>
                  </div>
                ))}
                {(!teamManagers || teamManagers.length === 0) && (
                  <p className="text-sm text-muted-foreground">No team managers</p>
                )}
              </CardContent>
            </Card>

            {/* Risks and Delays */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <AlertTriangle className="h-5 w-5 text-orange-500" />
                  Risks and Delays
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {risksAndDelays?.map((risk) => (
                  <div key={risk.id} className="space-y-2 p-3 border rounded-lg">
                    <div className="flex items-center justify-between">
                      <span className="font-medium text-sm">{risk.title}</span>
                      <Badge variant="outline">{risk.severity}</Badge>
                    </div>
                    <p className="text-xs text-muted-foreground">{risk.description}</p>
                    <Progress value={65} className="h-2" />
                  </div>
                ))}
                {(!risksAndDelays || risksAndDelays.length === 0) && (
                  <p className="text-sm text-muted-foreground">No risks detected</p>
                )}
              </CardContent>
            </Card>
          </div>
        </div>

        {/* Reports Section Placeholder */}
        <Card className="mt-6">
          <CardHeader>
            <CardTitle>Dashboard Reports</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-muted-foreground">
              In the future, we will be able to add a section where it will be possible to generate reports from this dashboard.
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
