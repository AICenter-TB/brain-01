import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Users, Bot, Shield, Activity } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';

export default function AdminDashboard() {
  const { user } = useAuth();

  const stats = [
    {
      title: 'Total Users',
      value: '245',
      icon: Users,
      description: 'Active users in the system'
    },
    {
      title: 'Active Agents',
      value: '12',
      icon: Bot,
      description: 'Currently enabled AI agents'
    },
    {
      title: 'Projects',
      value: '89',
      icon: Shield,
      description: 'Projects being managed'
    },
    {
      title: 'System Status',
      value: 'Healthy',
      icon: Activity,
      description: 'All systems operational'
    }
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Admin Dashboard</h1>
        <p className="text-muted-foreground">
          Welcome back, {user?.email}. Here's what's happening in your system.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        {stats.map((stat) => {
          const Icon = stat.icon;
          return (
            <Card key={stat.title}>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">
                  {stat.title}
                </CardTitle>
                <Icon className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{stat.value}</div>
                <p className="text-xs text-muted-foreground">
                  {stat.description}
                </p>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-7">
        <Card className="col-span-4">
          <CardHeader>
            <CardTitle>Recent Activity</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center">
              <div className="ml-4 space-y-1">
                <p className="text-sm font-medium leading-none">
                  New user registration
                </p>
                <p className="text-sm text-muted-foreground">
                  john.doe@example.com joined the platform
                </p>
              </div>
              <div className="ml-auto font-medium">2m ago</div>
            </div>
            <div className="flex items-center">
              <div className="ml-4 space-y-1">
                <p className="text-sm font-medium leading-none">
                  Agent deployed
                </p>
                <p className="text-sm text-muted-foreground">
                  Marketing AI agent activated
                </p>
              </div>
              <div className="ml-auto font-medium">1h ago</div>
            </div>
            <div className="flex items-center">
              <div className="ml-4 space-y-1">
                <p className="text-sm font-medium leading-none">
                  Project created
                </p>
                <p className="text-sm text-muted-foreground">
                  New project "Brand Campaign" initiated
                </p>
              </div>
              <div className="ml-auto font-medium">3h ago</div>
            </div>
          </CardContent>
        </Card>
        <Card className="col-span-3">
          <CardHeader>
            <CardTitle>Quick Actions</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <button className="w-full justify-start text-left font-normal bg-primary text-primary-foreground hover:bg-primary/90 h-10 px-4 py-2 rounded-md">
                Manage Users
              </button>
              <button className="w-full justify-start text-left font-normal border border-input bg-background hover:bg-accent hover:text-accent-foreground h-10 px-4 py-2 rounded-md">
                Configure Agents
              </button>
              <button className="w-full justify-start text-left font-normal border border-input bg-background hover:bg-accent hover:text-accent-foreground h-10 px-4 py-2 rounded-md">
                System Settings
              </button>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}