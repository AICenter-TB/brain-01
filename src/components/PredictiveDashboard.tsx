import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { 
  LineChart, Line, AreaChart, Area, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend 
} from "recharts";
import { TrendingUp, TrendingDown, AlertTriangle, CheckCircle, Clock, Target } from "lucide-react";
import { entityApi } from "@/lib/secureClient";
import { Skeleton } from "@/components/ui/skeleton";

export const PredictiveDashboard = () => {
  // Fetch projects with stages via entityApi
  const { data: projectsData, isLoading: loadingProjects } = useQuery({
    queryKey: ['predictive-projects'],
    queryFn: async () => {
      const { data, error } = await entityApi.projects.list({ limit: 100 });
      if (error) throw new Error(error.message);
      return data?.projects || data || [];
    }
  });

  // Predictive Analytics Calculations
  const analytics = useMemo(() => {
    if (!projectsData || !Array.isArray(projectsData)) return null;

    const projects = projectsData;
    const now = new Date();
    const activeProjects = projects.filter((p: any) => p.status === 'active');
    
    // Calculate completion predictions
    const predictions = activeProjects.map((project: any) => {
      const stages = project.project_stages || [];
      const totalStages = stages.length;
      const completedStages = stages.filter((s: any) => new Date(s.fim_previsto) < now).length;
      const progress = totalStages > 0 ? (completedStages / totalStages) * 100 : 0;
      
      // Predict completion date based on current progress
      const futureStages = stages.filter((s: any) => new Date(s.fim_previsto) > now);
      const latestDate = futureStages.reduce((latest: Date, stage: any) => {
        const date = new Date(stage.fim_previsto);
        return date > latest ? date : latest;
      }, now);

      return {
        name: project.nome,
        progress,
        predictedCompletion: latestDate,
        isDelayed: progress < 50 && futureStages.length > totalStages / 2,
        riskLevel: progress < 30 ? 'high' : progress < 60 ? 'medium' : 'low'
      };
    });

    // Calculate trend data (last 6 months)
    const monthlyData = [];
    for (let i = 5; i >= 0; i--) {
      const date = new Date();
      date.setMonth(date.getMonth() - i);
      const monthKey = date.toLocaleDateString('en-US', { month: 'short' });
      
      const completedInMonth = projects.filter((p: any) => {
        if (p.status !== 'completed') return false;
        const updatedDate = new Date(p.updated_at);
        return updatedDate.getMonth() === date.getMonth() && 
               updatedDate.getFullYear() === date.getFullYear();
      }).length;

      const startedInMonth = projects.filter((p: any) => {
        const createdDate = new Date(p.created_at);
        return createdDate.getMonth() === date.getMonth() && 
               createdDate.getFullYear() === date.getFullYear();
      }).length;

      monthlyData.push({
        month: monthKey,
        completed: completedInMonth,
        started: startedInMonth,
        predicted: Math.round(startedInMonth * 0.8) // Simple prediction
      });
    }

    // Status distribution
    const statusDistribution = [
      { name: 'Active', value: projects.filter((p: any) => p.status === 'active').length, color: '#10b981' },
      { name: 'Draft', value: projects.filter((p: any) => p.status === 'draft').length, color: '#6366f1' },
      { name: 'Completed', value: projects.filter((p: any) => p.status === 'completed').length, color: '#3b82f6' },
    ];

    return {
      predictions,
      monthlyData,
      statusDistribution,
      totalProjects: projects.length,
      activeProjects: activeProjects.length,
      avgProgress: predictions.reduce((sum: number, p: any) => sum + p.progress, 0) / predictions.length || 0
    };
  }, [projectsData]);

  if (loadingProjects) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-[300px] w-full" />
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Skeleton className="h-[250px]" />
          <Skeleton className="h-[250px]" />
        </div>
      </div>
    );
  }

  if (!analytics) return null;

  return (
    <div className="space-y-6">
      {/* Key Metrics */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Total Projects</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold">{analytics.totalProjects}</div>
            <p className="text-xs text-muted-foreground mt-1">All time</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Active Projects</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold text-green-600">{analytics.activeProjects}</div>
            <p className="text-xs text-muted-foreground mt-1">In progress</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Avg Progress</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold">{Math.round(analytics.avgProgress)}%</div>
            <Progress value={analytics.avgProgress} className="mt-2" />
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Risk Projects</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold text-orange-600">
              {analytics.predictions.filter((p: any) => p.riskLevel === 'high').length}
            </div>
            <p className="text-xs text-muted-foreground mt-1">Needs attention</p>
          </CardContent>
        </Card>
      </div>

      {/* Trends Chart */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <TrendingUp className="h-5 w-5" />
            Project Trends & Predictions
          </CardTitle>
          <CardDescription>
            Historical data and predicted project completions
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ResponsiveContainer width="100%" height={300}>
            <AreaChart data={analytics.monthlyData}>
              <CartesianGrid strokeDasharray="3 3" className="opacity-30" />
              <XAxis 
                dataKey="month" 
                fontSize={12}
                tickLine={false}
                axisLine={false}
              />
              <YAxis fontSize={12} tickLine={false} axisLine={false} />
              <Tooltip 
                contentStyle={{
                  backgroundColor: 'hsl(var(--background))',
                  border: '1px solid hsl(var(--border))',
                  borderRadius: '6px',
                }}
              />
              <Legend />
              <Area 
                type="monotone" 
                dataKey="started" 
                stackId="1"
                stroke="hsl(var(--primary))" 
                fill="hsl(var(--primary))"
                fillOpacity={0.6}
                name="Started"
              />
              <Area 
                type="monotone" 
                dataKey="completed" 
                stackId="2"
                stroke="#10b981" 
                fill="#10b981"
                fillOpacity={0.6}
                name="Completed"
              />
              <Line 
                type="monotone" 
                dataKey="predicted" 
                stroke="#f59e0b"
                strokeWidth={2}
                strokeDasharray="5 5"
                name="Predicted"
                dot={{ r: 4 }}
              />
            </AreaChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      {/* Status Distribution and Risk Analysis */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Status Distribution Pie Chart */}
        <Card>
          <CardHeader>
            <CardTitle>Status Distribution</CardTitle>
            <CardDescription>Current project statuses</CardDescription>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={250}>
              <PieChart>
                <Pie
                  data={analytics.statusDistribution}
                  cx="50%"
                  cy="50%"
                  labelLine={false}
                  label={(entry) => `${entry.name}: ${entry.value}`}
                  outerRadius={80}
                  fill="#8884d8"
                  dataKey="value"
                >
                  {analytics.statusDistribution.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        {/* Risk Analysis */}
        <Card>
          <CardHeader>
            <CardTitle>Risk Analysis</CardTitle>
            <CardDescription>Projects requiring attention</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {analytics.predictions
              .filter((p: any) => p.riskLevel !== 'low')
              .slice(0, 4)
              .map((project: any, index: number) => (
                <div key={index} className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium">{project.name}</span>
                    <Badge 
                      variant={project.riskLevel === 'high' ? 'destructive' : 'default'}
                      className="capitalize"
                    >
                      {project.riskLevel === 'high' ? (
                        <AlertTriangle className="h-3 w-3 mr-1" />
                      ) : (
                        <Clock className="h-3 w-3 mr-1" />
                      )}
                      {project.riskLevel}
                    </Badge>
                  </div>
                  <Progress value={project.progress} className="h-2" />
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span>{Math.round(project.progress)}% complete</span>
                    <span>Due: {project.predictedCompletion.toLocaleDateString()}</span>
                  </div>
                </div>
              ))}
            {analytics.predictions.filter((p: any) => p.riskLevel !== 'low').length === 0 && (
              <div className="flex items-center justify-center py-8 text-green-600">
                <CheckCircle className="h-5 w-5 mr-2" />
                <span>All projects on track!</span>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
};
