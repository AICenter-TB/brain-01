import { useState, useEffect } from 'react';
import AdminLayout from '@/components/admin/AdminLayout';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Users, Bot, Shield, MessageSquare } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { entityApi, isSecureModeEnabled } from '@/lib/secureClient';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

interface DashboardStats {
  totalUsers: number;
  activeAgents: number;
  totalProjects: number;
  pendingRequests: number;
}

interface RecentActivity {
  id: string;
  type: string;
  description: string;
  time: string;
}

export default function AdminDashboard() {
  const { user } = useAuth();
  const [stats, setStats] = useState<DashboardStats>({
    totalUsers: 0,
    activeAgents: 0,
    totalProjects: 0,
    pendingRequests: 0
  });
  const [recentActivity, setRecentActivity] = useState<RecentActivity[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadDashboardData();
  }, []);

  const loadDashboardData = async () => {
    try {
      setLoading(true);
      
      if (isSecureModeEnabled()) {
        // Use secure API
        const { data, error } = await entityApi.settings.getDashboardStats();
        
        if (error) throw error;
        
        if (data) {
          setStats(data.stats);
          
          // Format activities
          const activities: RecentActivity[] = (data.activities || []).map((activity: any) => ({
            id: activity.id,
            type: activity.action.includes('project') ? 'project' : 'user',
            description: activity.action,
            time: getTimeAgo(activity.timestamp)
          }));
          
          setRecentActivity(activities);
        }
      } else {
        // Fallback to direct Supabase calls
        const [usersCount, agentsCount, projectsCount] = await Promise.all([
          supabase.from('profiles').select('id', { count: 'exact' }),
          supabase.from('agents').select('id', { count: 'exact' }).eq('status', 'available'),
          supabase.from('projects').select('id', { count: 'exact' })
        ]);

        setStats({
          totalUsers: usersCount.count || 0,
          activeAgents: agentsCount.count || 0,
          totalProjects: projectsCount.count || 0,
          pendingRequests: 0
        });

        // Load recent activity
        const { data: recentProjects } = await supabase
          .from('projects')
          .select('id, nome, created_at')
          .order('created_at', { ascending: false })
          .limit(3);

        const { data: recentUsers } = await supabase
          .from('profiles')
          .select('id, email, created_at')
          .order('created_at', { ascending: false })
          .limit(2);

        const activities: RecentActivity[] = [];
        
        if (recentProjects) {
          recentProjects.forEach(project => {
            activities.push({
              id: project.id,
              type: 'project',
              description: `New project "${project.nome}" created`,
              time: getTimeAgo(project.created_at)
            });
          });
        }

        if (recentUsers) {
          recentUsers.forEach(userProfile => {
            activities.push({
              id: userProfile.id,
              type: 'user',
              description: `${userProfile.email} joined the platform`,
              time: getTimeAgo(userProfile.created_at)
            });
          });
        }

        activities.sort((a, b) => new Date(b.time).getTime() - new Date(a.time).getTime());
        setRecentActivity(activities.slice(0, 5));
      }
    } catch (error) {
      console.error('Error loading dashboard data:', error);
      toast.error('Failed to load dashboard data');
    } finally {
      setLoading(false);
    }
  };

  const getTimeAgo = (dateString: string): string => {
    const date = new Date(dateString);
    const now = new Date();
    const diffInMinutes = Math.floor((now.getTime() - date.getTime()) / (1000 * 60));
    
    if (diffInMinutes < 1) return 'just now';
    if (diffInMinutes < 60) return `${diffInMinutes}m ago`;
    if (diffInMinutes < 1440) return `${Math.floor(diffInMinutes / 60)}h ago`;
    return `${Math.floor(diffInMinutes / 1440)}d ago`;
  };

  const dashboardStats = [
    {
      title: 'Total Users',
      value: loading ? '...' : stats.totalUsers.toString(),
      icon: Users,
      description: 'Registered users in the system'
    },
    {
      title: 'Active Agents',
      value: loading ? '...' : stats.activeAgents.toString(),
      icon: Bot,
      description: 'Currently available AI agents'
    },
    {
      title: 'Projects',
      value: loading ? '...' : stats.totalProjects.toString(),
      icon: Shield,
      description: 'Projects being managed'
    },
    {
      title: 'Pending Requests',
      value: loading ? '...' : stats.pendingRequests.toString(),
      icon: MessageSquare,
      description: 'Agent requests awaiting processing'
    }
  ];

  return (
    <AdminLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Admin Dashboard</h1>
          <p className="text-muted-foreground">
            Welcome back, {user?.email}. Here's what's happening in your system.
          </p>
        </div>

        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          {dashboardStats.map((stat) => {
            const Icon = stat.icon;
            return (
              <Card key={stat.title} className="border-border bg-card">
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium text-card-foreground">
                    {stat.title}
                  </CardTitle>
                  <Icon className="h-4 w-4 text-muted-foreground" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold text-card-foreground">{stat.value}</div>
                  <p className="text-xs text-muted-foreground">
                    {stat.description}
                  </p>
                </CardContent>
              </Card>
            );
          })}
        </div>

        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-7">
          <Card className="col-span-4 border-border bg-card">
            <CardHeader>
              <CardTitle className="text-card-foreground">Recent Activity</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {loading ? (
                <div className="text-sm text-muted-foreground">
                  Loading recent activity...
                </div>
              ) : recentActivity.length === 0 ? (
                <div className="text-sm text-muted-foreground">
                  No recent activity found
                </div>
              ) : (
                recentActivity.map((activity) => (
                  <div key={activity.id} className="flex items-center">
                    <div className="ml-4 space-y-1">
                      <p className="text-sm font-medium leading-none text-card-foreground">
                        {activity.type === 'project' ? 'Project created' : 'New user registration'}
                      </p>
                      <p className="text-sm text-muted-foreground">
                        {activity.description}
                      </p>
                    </div>
                    <div className="ml-auto font-medium text-card-foreground">{activity.time}</div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
          <Card className="col-span-3 border-border bg-card">
            <CardHeader>
              <CardTitle className="text-card-foreground">Quick Actions</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <button className="w-full justify-start text-left font-normal bg-primary text-primary-foreground hover:bg-primary/90 h-10 px-4 py-2 rounded-md transition-colors">
                  Manage Users
                </button>
                <button className="w-full justify-start text-left font-normal border border-input bg-background hover:bg-accent hover:text-accent-foreground h-10 px-4 py-2 rounded-md transition-colors">
                  Configure Agents
                </button>
                <button className="w-full justify-start text-left font-normal border border-input bg-background hover:bg-accent hover:text-accent-foreground h-10 px-4 py-2 rounded-md transition-colors">
                  System Settings
                </button>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </AdminLayout>
  );
}
