import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useSecureAuth } from "@/hooks/useSecureAuth";
import { useQuery } from "@tanstack/react-query";
import { entityApi } from "@/lib/secureClient";
import { AlertTriangle, TrendingUp, CheckCircle2, Clock, Users, Eye, Search, Filter } from "lucide-react";
import { LineChart, Line, PieChart, Pie, Cell, ResponsiveContainer, XAxis, YAxis, CartesianGrid, Tooltip, Legend } from "recharts";
import { format, subMonths, startOfMonth } from "date-fns";
import { ProjectViewModal } from "@/components/pm-dashboard/ProjectViewModal";
import { useState, useMemo, useEffect } from "react";
import { PageBreadcrumb } from "@/components/PageBreadcrumb";
import { useSystemPermissions } from "@/hooks/useSystemPermissions";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
export default function PMDashboard() {
  const { userId } = useSecureAuth();
  const { canAccessPMDashboard, canAccessOtherProjects, loading: permLoading } = useSystemPermissions();
  const navigate = useNavigate();
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [projectViewModalOpen, setProjectViewModalOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [memberFilter, setMemberFilter] = useState<string>("all");
  const [projectFilter, setProjectFilter] = useState<string>("all");
  const [quarterFilter, setQuarterFilter] = useState<string>("all");

  // Guard: redirect if no permission
  useEffect(() => {
    if (!permLoading && !canAccessPMDashboard && !canAccessOtherProjects) {
      toast.error("Access denied. Contact your administrator.");
      navigate("/", { replace: true });
    }
  }, [permLoading, canAccessPMDashboard, canAccessOtherProjects, navigate]);

  // Fetch all projects statistics - filtered
  const { data: projectsStats } = useQuery({
    queryKey: ['pm-projects-stats', memberFilter, projectFilter, quarterFilter],
    queryFn: async () => {
      // Use entityApi to fetch projects
      const response = await entityApi.projects.list();
      
      if (response.error) {
        console.error('[PMDashboard] Error fetching projects:', response.error);
        return {
          activeProjects: 0,
          completedProjects: 0,
          canceledProjects: 0,
          completionRate: 0,
          totalProjects: 0,
          projects: [],
          monthlyData: []
        };
      }
      
      const raw = response.data as any;
      let projects = Array.isArray(raw)
        ? raw
        : (raw?.data || raw?.projects || raw?.items || []);
      
      // Apply filters on client side
      if (projectFilter !== 'all') {
        projects = projects.filter((p: any) => p.id === projectFilter);
      }
      
      // Filter by quarter
      if (quarterFilter !== 'all') {
        const [year, quarter] = quarterFilter.split('-Q');
        const quarterNum = parseInt(quarter);
        const startMonth = (quarterNum - 1) * 3;
        const startDate = new Date(parseInt(year), startMonth, 1);
        const endDate = new Date(parseInt(year), startMonth + 3, 0);
        
        projects = projects.filter((p: any) => {
          const createdAt = new Date(p.created_at);
          return createdAt >= startDate && createdAt <= endDate;
        });
      }
      
      // Filter by PM/PO (member)
      if (memberFilter !== 'all') {
        projects = projects.filter((p: any) => p.pm_po_id === memberFilter);
      }
      
      const activeProjects = projects.filter((p: any) => p.status === 'active' || p.status === 'in_progress').length;
      const completedProjects = projects.filter((p: any) => p.status === 'completed').length;
      const canceledProjects = projects.filter((p: any) => p.status === 'canceled').length;
      const totalProjects = projects.length;
      const completionRate = totalProjects > 0 ? Math.round((completedProjects / totalProjects) * 100) : 0;

      // Generate monthly progress data for last 6 months
      const monthlyData = [];
      for (let i = 5; i >= 0; i--) {
        const date = subMonths(new Date(), i);
        const monthStart = startOfMonth(date);
        const monthProjects = projects.filter((p: any) => 
          new Date(p.created_at) <= date
        );
        
        const completed = monthProjects.filter((p: any) => 
          p.status === 'completed' && new Date(p.updated_at) <= date
        ).length;
        
        monthlyData.push({
          month: format(monthStart, 'MMM'),
          projects: monthProjects.length,
          completed
        });
      }

      return {
        activeProjects,
        completedProjects,
        canceledProjects,
        completionRate,
        totalProjects,
        projects,
        monthlyData
      };
    }
  });

  // Fetch ongoing projects with progress - filtered
  const { data: ongoingProjects } = useQuery({
    queryKey: ['pm-ongoing-projects', memberFilter, projectFilter, quarterFilter],
    queryFn: async () => {
      // Use entityApi to fetch projects
      const response = await entityApi.projects.list();
      
      if (response.error) {
        console.error('[PMDashboard] Error fetching ongoing projects:', response.error);
        return [];
      }
      
      const raw = response.data as any;
      const projectsArray = Array.isArray(raw)
        ? raw
        : (raw?.data || raw?.projects || raw?.items || []);

      let projects = (projectsArray || []).filter((p: any) =>
        p.status === 'active' || p.status === 'in_progress'
      );
      
      // Apply filters
      if (projectFilter !== 'all') {
        projects = projects.filter((p: any) => p.id === projectFilter);
      }
      
      if (quarterFilter !== 'all') {
        const [year, quarter] = quarterFilter.split('-Q');
        const quarterNum = parseInt(quarter);
        const startMonth = (quarterNum - 1) * 3;
        const startDate = new Date(parseInt(year), startMonth, 1);
        const endDate = new Date(parseInt(year), startMonth + 3, 0);
        
        projects = projects.filter((p: any) => {
          const createdAt = new Date(p.created_at);
          return createdAt >= startDate && createdAt <= endDate;
        });
      }
      
      if (memberFilter !== 'all') {
        projects = projects.filter((p: any) => p.pm_po_id === memberFilter);
      }
      
      // Sort by created_at descending
      projects.sort((a: any, b: any) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

      return projects.map((project: any) => {
        const stages = project.project_stages || project.stages || [];
        const completedStages = stages.filter((s: any) => s.status === 'completed').length;
        const progress = stages.length > 0 ? Math.round((completedStages / stages.length) * 100) : 0;
        
        return {
          id: project.id,
          name: project.nome || project.name || 'Project',
          progress,
          totalStages: stages.length,
          completedStages,
          status: progress < 30 ? 'danger' : progress < 70 ? 'warning' : 'success'
        };
      });
    }
  });

  // Filter projects based on search query
  const filteredProjects = ongoingProjects?.filter(project => 
    project.name.toLowerCase().includes(searchQuery.toLowerCase())
  ) || [];

  const handleViewProject = (projectId: string) => {
    setSelectedProjectId(projectId);
    setProjectViewModalOpen(true);
  };

  // Fetch team managers (PM/PO) - for filter dropdown
  const { data: teamManagers } = useQuery({
    queryKey: ['pm-team-managers'],
    queryFn: async () => {
      // Call profiles-api with user_type filter
      const response = await entityApi.call('profiles-api', 'listar', { 
        limit: 20,
        user_type: 'project_manager'
      });
      
      if (response.error) {
        console.error('[PMDashboard] Error fetching team managers:', response.error);
        return [];
      }
      
      // Handle both array and paginated response formats
      const profiles = Array.isArray(response.data) ? response.data : (response.data as any)?.data || [];
      return profiles;
    }
  });

  // Filtered team managers for display - based on memberFilter
  const displayedTeamManagers = useMemo(() => {
    if (memberFilter === 'all') {
      return teamManagers?.slice(0, 6) || [];
    }
    return teamManagers?.filter(m => m.id === memberFilter) || [];
  }, [teamManagers, memberFilter]);

  // Fetch risks and delays (using stage completion requests as proxy) - filtered
  const { data: risksAndDelays } = useQuery({
    queryKey: ['pm-risks-delays', projectFilter, memberFilter],
    queryFn: async () => {
      // Use secureClient to fetch stage completion requests via data-proxy
      const { secureClient } = await import('@/lib/secureClient');
      
      let query = secureClient
        .from('stage_completion_requests')
        .select('*, project_stages(nome), projects(nome, pm_po_id)')
        .eq('status', 'rejected')
        .limit(10);
      
      const response = await query.execute();
      
      if (response.error) {
        console.error('[PMDashboard] Error fetching risks:', response.error);
        return [];
      }
      
      let filteredData = response.data || [];
      
      // Apply filters
      if (projectFilter !== 'all') {
        filteredData = filteredData.filter((item: any) => item.project_id === projectFilter);
      }
      
      if (memberFilter !== 'all') {
        filteredData = filteredData.filter((item: any) => item.projects?.pm_po_id === memberFilter);
      }

      return filteredData.slice(0, 3).map((item: any) => ({
        id: item.id,
        title: item.project_stages?.nome || item.stage_name || 'Stage',
        description: item.rejection_reason || 'Needs attention',
        severity: 'medium' as const,
        project: item.projects?.nome || item.project_name || 'Project'
      }));
    }
  });

  const statusData = [
    { name: 'Active', value: projectsStats?.activeProjects || 0, color: '#3b82f6' },
    { name: 'Completed', value: projectsStats?.completedProjects || 0, color: '#10b981' },
    { name: 'Canceled', value: projectsStats?.canceledProjects || 0, color: '#ef4444' },
  ].filter(item => item.value > 0);

  const COLORS = ['#3b82f6', '#10b981', '#ef4444', '#f59e0b'];

  // Get quarters for filter
  const quarterOptions = useMemo(() => {
    const currentYear = new Date().getFullYear();
    return [
      { value: "all", label: "All Quarters" },
      { value: `${currentYear}-Q1`, label: `Q1 ${currentYear}` },
      { value: `${currentYear}-Q2`, label: `Q2 ${currentYear}` },
      { value: `${currentYear}-Q3`, label: `Q3 ${currentYear}` },
      { value: `${currentYear}-Q4`, label: `Q4 ${currentYear}` },
      { value: `${currentYear - 1}-Q1`, label: `Q1 ${currentYear - 1}` },
      { value: `${currentYear - 1}-Q2`, label: `Q2 ${currentYear - 1}` },
      { value: `${currentYear - 1}-Q3`, label: `Q3 ${currentYear - 1}` },
      { value: `${currentYear - 1}-Q4`, label: `Q4 ${currentYear - 1}` },
    ];
  }, []);

  // Fetch all projects for filter dropdown (unfiltered)
  const { data: allProjects } = useQuery({
    queryKey: ['pm-all-projects-for-filter'],
    queryFn: async () => {
      const response = await entityApi.projects.list();
      if (response.error) {
        console.error('[PMDashboard] Error fetching all projects:', response.error);
        return [];
      }
      const raw = response.data as any;
      const projects = Array.isArray(raw)
        ? raw
        : (raw?.data || raw?.projects || raw?.items || []);
      // Sort by name
      return projects.sort((a: any, b: any) => (a.nome || '').localeCompare(b.nome || ''));
    }
  });

  // Get unique project names for filter
  const projectOptions = useMemo(() => {
    return [
      { value: "all", label: "All Projects" },
      ...(allProjects || []).map(p => ({ value: p.id, label: p.nome }))
    ];
  }, [allProjects]);

  return (
    <div className="min-h-full bg-background">
      <div className="container mx-auto px-4 py-8">
        <PageBreadcrumb items={[{ label: "PM/PO Dashboard" }]} />
        {/* Header */}
        <div className="mb-6">
          <h1 className="text-4xl font-bold mb-2">PM/PO Projects Interface</h1>
          <p className="text-muted-foreground">
            This interface aims to provide an overview for project leaders and managers.
          </p>
        </div>

        {/* Filters */}
        <div className="flex flex-wrap items-center gap-4 mb-8 p-4 bg-muted/30 rounded-xl border border-border">
          <div className="flex items-center gap-2">
            <Filter className="h-4 w-4 text-muted-foreground" />
            <span className="text-sm font-medium text-muted-foreground">Filters:</span>
          </div>
          
          <Select value={memberFilter} onValueChange={setMemberFilter}>
            <SelectTrigger className="w-[180px] bg-background">
              <SelectValue placeholder="Members" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Members</SelectItem>
              {teamManagers?.map(manager => (
                <SelectItem key={manager.id} value={manager.id}>
                  {manager.display_name || manager.email}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={projectFilter} onValueChange={setProjectFilter}>
            <SelectTrigger className="w-[200px] bg-background">
              <SelectValue placeholder="Projects" />
            </SelectTrigger>
            <SelectContent>
              {projectOptions.map(option => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={quarterFilter} onValueChange={setQuarterFilter}>
            <SelectTrigger className="w-[150px] bg-background">
              <SelectValue placeholder="Quarter" />
            </SelectTrigger>
            <SelectContent>
              {quarterOptions.map(option => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          {(memberFilter !== "all" || projectFilter !== "all" || quarterFilter !== "all") && (
            <Button 
              variant="ghost" 
              size="sm"
              onClick={() => {
                setMemberFilter("all");
                setProjectFilter("all");
                setQuarterFilter("all");
              }}
              className="text-muted-foreground hover:text-foreground"
            >
              Clear filters
            </Button>
          )}
        </div>

        {/* Stats Cards */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
          <Card className="relative overflow-hidden">
            <CardContent className="p-4">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-xs font-medium text-muted-foreground mb-1">Total Projects</p>
                  <div className="text-2xl font-bold">{projectsStats?.totalProjects || 0}</div>
                  <p className="text-[10px] text-muted-foreground mt-1">All projects in system</p>
                </div>
                <Users className="h-4 w-4 text-muted-foreground/50" />
              </div>
            </CardContent>
          </Card>

          <Card className="relative overflow-hidden">
            <CardContent className="p-4">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-xs font-medium text-muted-foreground mb-1">Active Projects</p>
                  <div className="text-2xl font-bold">{projectsStats?.activeProjects || 0}</div>
                  <p className="text-[10px] text-muted-foreground mt-1">Currently running</p>
                </div>
                <TrendingUp className="h-4 w-4 text-muted-foreground/50" />
              </div>
            </CardContent>
          </Card>

          <Card className="relative overflow-hidden">
            <CardContent className="p-4">
              <div className="flex items-start justify-between">
                <div className="flex-1">
                  <p className="text-xs font-medium text-muted-foreground mb-1">Completion Rate</p>
                  <div className="text-2xl font-bold">{projectsStats?.completionRate || 0}%</div>
                  <Progress value={projectsStats?.completionRate || 0} className="mt-2 h-1.5" />
                </div>
                <CheckCircle2 className="h-4 w-4 text-muted-foreground/50" />
              </div>
            </CardContent>
          </Card>

          <Card className="relative overflow-hidden">
            <CardContent className="p-4">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-xs font-medium text-muted-foreground mb-1">Completed Projects</p>
                  <div className="text-2xl font-bold">{projectsStats?.completedProjects || 0}</div>
                  <p className="text-[10px] text-muted-foreground mt-1">Total finished</p>
                </div>
                <CheckCircle2 className="h-4 w-4 text-muted-foreground/50" />
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Charts Row */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
          <Card>
            <CardHeader>
              <CardTitle>Monthly Progress</CardTitle>
              <p className="text-sm text-muted-foreground">Projects growth over last 6 months</p>
            </CardHeader>
            <CardContent>
              <div className="h-[300px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={projectsStats?.monthlyData || []}>
                    <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
                    <XAxis 
                      dataKey="month" 
                      className="text-xs"
                      stroke="hsl(var(--muted-foreground))"
                    />
                    <YAxis 
                      className="text-xs"
                      stroke="hsl(var(--muted-foreground))"
                    />
                    <Tooltip 
                      contentStyle={{ 
                        backgroundColor: 'hsl(var(--background))',
                        border: '1px solid hsl(var(--border))',
                        borderRadius: '8px'
                      }}
                    />
                    <Legend />
                    <Line 
                      type="monotone" 
                      dataKey="projects" 
                      stroke="#3b82f6" 
                      strokeWidth={2}
                      name="Total Projects"
                      animationDuration={1000}
                    />
                    <Line 
                      type="monotone" 
                      dataKey="completed" 
                      stroke="#10b981" 
                      strokeWidth={2}
                      name="Completed"
                      animationDuration={1000}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Project Status Distribution</CardTitle>
              <p className="text-sm text-muted-foreground">Current status breakdown</p>
            </CardHeader>
            <CardContent>
              <div className="h-[300px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={statusData}
                      cx="50%"
                      cy="50%"
                      labelLine={false}
                      label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                      outerRadius={80}
                      fill="#8884d8"
                      dataKey="value"
                      animationDuration={1000}
                    >
                      {statusData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip 
                      contentStyle={{ 
                        backgroundColor: 'hsl(var(--background))',
                        border: '1px solid hsl(var(--border))',
                        borderRadius: '8px'
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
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
              <div className="relative mt-2">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Search projects..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-9"
                />
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              {filteredProjects.length > 0 ? (
                filteredProjects.map((project) => (
                  <div key={project.id} className="space-y-2 p-4 border rounded-lg hover:bg-muted/50 transition-colors">
                    <div className="flex items-center justify-between">
                      <div className="flex-1">
                        <span className="font-medium">{project.name}</span>
                        <p className="text-xs text-muted-foreground mt-1">
                          {project.completedStages} of {project.totalStages} stages completed
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge variant={
                          project.status === 'danger' ? 'destructive' : 
                          project.status === 'warning' ? 'secondary' : 
                          'default'
                        }>
                          {project.progress}%
                        </Badge>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleViewProject(project.id)}
                        >
                          <Eye className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                    <Progress 
                      value={project.progress} 
                      className="h-2"
                    />
                  </div>
                ))
              ) : (
                <div className="flex flex-col items-center justify-center py-8 text-muted-foreground">
                  <Users className="h-12 w-12 mb-2 opacity-50" />
                  <p className="text-sm">
                    {searchQuery ? 'No projects found matching your search' : 'No ongoing projects found'}
                  </p>
                </div>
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
              {displayedTeamManagers?.map((manager) => (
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
                {(!displayedTeamManagers || displayedTeamManagers.length === 0) && (
                  <p className="text-sm text-muted-foreground">No team managers found</p>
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

      {/* Project View Modal */}
      <ProjectViewModal
        projectId={selectedProjectId}
        open={projectViewModalOpen}
        onOpenChange={setProjectViewModalOpen}
      />
    </div>
  );
}
