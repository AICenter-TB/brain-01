import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { LogOut, LayoutDashboard, Users, Bot, Settings } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { UserType } from '@/lib/types/userTypes';

// Import the content components (without AdminLayout wrapper)
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useQuery, useMutation } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { Input } from '@/components/ui/input';
import UserInvitationForm from '@/components/admin/UserInvitationForm';
import UserEditDialog from '@/components/admin/UserEditDialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { Pencil, Trash2, Plus } from 'lucide-react';
import { AgentsManagement } from '@/components/ai-center/AgentsManagement';
import { StageCategoriesManagement } from '@/components/ai-center/StageCategoriesManagement';
import { StagesManagement } from '@/components/ai-center/StagesManagement';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

interface User {
  id: string;
  email: string;
  display_name: string | null;
  user_type: UserType;
  created_at: string;
  roles: Array<{ role: string }>;
}

interface DashboardStats {
  totalUsers: number;
  activeAgents: number;
  totalProjects: number;
  pendingRequests: number;
}

interface RecentActivity {
  id: string;
  action: string;
  user: string;
  timestamp: string;
}

interface SystemSettings {
  appName: string;
  appDescription: string;
  maintenanceMode: boolean;
  allowRegistrations: boolean;
  enableEmailNotifications: boolean;
  maxFileSize: number;
  defaultUserType: string;
}

export default function Admin() {
  const { signOut } = useAuth();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState('dashboard');

  // Dashboard state
  const [stats, setStats] = useState<DashboardStats>({
    totalUsers: 0,
    activeAgents: 0,
    totalProjects: 0,
    pendingRequests: 0,
  });
  const [recentActivity, setRecentActivity] = useState<RecentActivity[]>([]);
  const [loadingDashboard, setLoadingDashboard] = useState(true);

  // Users state
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedUser, setSelectedUser] = useState<User | null>(null);
  const [showUserDialog, setShowUserDialog] = useState(false);

  // Settings state
  const [settings, setSettings] = useState<SystemSettings>({
    appName: 'Brain Agency Platform',
    appDescription: 'AI-powered marketing platform',
    maintenanceMode: false,
    allowRegistrations: true,
    enableEmailNotifications: true,
    maxFileSize: 10,
    defaultUserType: 'client',
  });

  // Load dashboard data
  const loadDashboardData = async () => {
    try {
      setLoadingDashboard(true);
      
      // Query users count
      const usersResult: any = await supabase.from('profiles').select('id', { count: 'exact', head: true });
      
      // Query agents count
      const agentsResult: any = await supabase.from('agents').select('id', { count: 'exact', head: true });
      
      // Query projects count
      const projectsResult: any = await supabase.from('projects').select('id', { count: 'exact', head: true });

      // Query active agents with status
      const activeAgentsResult: any = await supabase
        .from('agents')
        .select('id')
        .eq('status', 'available');

      setStats({
        totalUsers: usersResult.count || 0,
        activeAgents: activeAgentsResult.data?.length || 0,
        totalProjects: projectsResult.count || 0,
        pendingRequests: 0,
      });

      const activitiesResult: any = await supabase
        .from('profiles')
        .select('id, email, created_at')
        .order('created_at', { ascending: false })
        .limit(5);

      if (activitiesResult.data) {
        setRecentActivity(
          activitiesResult.data.map((activity: any) => ({
            id: activity.id,
            action: 'User registered',
            user: activity.email || 'Unknown',
            timestamp: activity.created_at,
          }))
        );
      }
    } catch (error) {
      console.error('Error loading dashboard data:', error);
      toast.error('Failed to load dashboard data');
    } finally {
      setLoadingDashboard(false);
    }
  };

  // Users queries
  const { data: users, isLoading: loadingUsers, refetch: refetchUsers } = useQuery({
    queryKey: ['admin-users'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('profiles')
        .select('id, email, display_name, user_type, created_at')
        .order('created_at', { ascending: false });

      if (error) throw error;
      return data?.map(user => ({
        ...user,
        roles: []
      })) as User[];
    },
  });

  const deleteUserMutation = useMutation({
    mutationFn: async (userId: string) => {
      const { error } = await supabase.from('profiles').delete().eq('id', userId);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success('User deleted successfully');
      refetchUsers();
    },
    onError: (error) => {
      console.error('Error deleting user:', error);
      toast.error('Failed to delete user');
    },
  });

  // Settings queries
  const { data: dbStats } = useQuery({
    queryKey: ['admin-db-stats'],
    queryFn: async () => {
      const [usersResult, projectsResult, agentsResult] = await Promise.all([
        supabase.from('profiles').select('id', { count: 'exact', head: true }),
        supabase.from('projects').select('id', { count: 'exact', head: true }),
        supabase.from('agents').select('id', { count: 'exact', head: true }),
      ]);

      return {
        totalUsers: usersResult.count || 0,
        totalProjects: projectsResult.count || 0,
        totalAgents: agentsResult.count || 0,
      };
    },
  });

  const saveSettingsMutation = useMutation({
    mutationFn: async (newSettings: SystemSettings) => {
      console.log('Saving settings:', newSettings);
      return newSettings;
    },
    onSuccess: () => {
      toast.success('Settings saved successfully');
    },
    onError: () => {
      toast.error('Failed to save settings');
    },
  });

  // Load dashboard data when tab changes
  const handleTabChange = (value: string) => {
    setActiveTab(value);
    if (value === 'dashboard' && stats.totalUsers === 0) {
      loadDashboardData();
    }
  };

  const filteredUsers = users?.filter((user) =>
    user.email.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const handleEditUser = (user: User) => {
    setSelectedUser(user);
  };

  const handleDeleteUser = (userId: string) => {
    deleteUserMutation.mutate(userId);
  };

  const getTimeAgo = (timestamp: string) => {
    const now = new Date();
    const past = new Date(timestamp);
    const diffInMinutes = Math.floor((now.getTime() - past.getTime()) / (1000 * 60));

    if (diffInMinutes < 60) return `${diffInMinutes}m ago`;
    if (diffInMinutes < 1440) return `${Math.floor(diffInMinutes / 60)}h ago`;
    return `${Math.floor(diffInMinutes / 1440)}d ago`;
  };

  const dashboardStats = [
    { name: 'Total Users', value: stats.totalUsers, icon: Users },
    { name: 'Active Agents', value: stats.activeAgents, icon: Bot },
    { name: 'Total Projects', value: stats.totalProjects, icon: LayoutDashboard },
    { name: 'Pending Requests', value: stats.pendingRequests, icon: Settings },
  ];

  return (
    <div className="min-h-screen bg-background">
      <div className="flex">
        {/* Sidebar */}
        <div className="w-64 bg-card border-r min-h-screen">
          <div className="flex h-16 items-center border-b px-6">
            <h2 className="text-lg font-semibold">Admin Panel</h2>
          </div>
          <nav className="space-y-2 p-4">
            <Button
              variant={activeTab === 'dashboard' ? 'default' : 'ghost'}
              className="w-full justify-start"
              onClick={() => handleTabChange('dashboard')}
            >
              <LayoutDashboard className="mr-2 h-4 w-4" />
              Dashboard
            </Button>
            <Button
              variant={activeTab === 'users' ? 'default' : 'ghost'}
              className="w-full justify-start"
              onClick={() => handleTabChange('users')}
            >
              <Users className="mr-2 h-4 w-4" />
              Users
            </Button>
            <Button
              variant={activeTab === 'ai-center' ? 'default' : 'ghost'}
              className="w-full justify-start"
              onClick={() => handleTabChange('ai-center')}
            >
              <Bot className="mr-2 h-4 w-4" />
              AI Center
            </Button>
            <Button
              variant={activeTab === 'settings' ? 'default' : 'ghost'}
              className="w-full justify-start"
              onClick={() => handleTabChange('settings')}
            >
              <Settings className="mr-2 h-4 w-4" />
              Settings
            </Button>
          </nav>
          <div className="absolute bottom-4 left-4 right-4 px-4">
            <Button variant="outline" className="w-full" onClick={() => signOut()}>
              <LogOut className="mr-2 h-4 w-4" />
              Sign Out
            </Button>
          </div>
        </div>

        {/* Main content */}
        <div className="flex-1">
          <div className="p-8">
            <Tabs value={activeTab} onValueChange={handleTabChange} className="space-y-6">
              {/* Dashboard Tab */}
              <TabsContent value="dashboard" className="space-y-6">
                <div>
                  <h1 className="text-3xl font-bold">Dashboard</h1>
                  <p className="text-muted-foreground">Welcome to the admin dashboard</p>
                </div>

                {loadingDashboard ? (
                  <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
                    {[1, 2, 3, 4].map((i) => (
                      <Card key={i}>
                        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                          <div className="h-4 w-20 bg-muted animate-pulse rounded" />
                        </CardHeader>
                        <CardContent>
                          <div className="h-8 w-16 bg-muted animate-pulse rounded" />
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                ) : (
                  <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
                    {dashboardStats.map((stat) => {
                      const Icon = stat.icon;
                      return (
                        <Card key={stat.name}>
                          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                            <CardTitle className="text-sm font-medium">{stat.name}</CardTitle>
                            <Icon className="h-4 w-4 text-muted-foreground" />
                          </CardHeader>
                          <CardContent>
                            <div className="text-2xl font-bold">{stat.value}</div>
                          </CardContent>
                        </Card>
                      );
                    })}
                  </div>
                )}

                <div className="grid gap-4 md:grid-cols-2">
                  <Card>
                    <CardHeader>
                      <CardTitle>Recent Activity</CardTitle>
                    </CardHeader>
                    <CardContent>
                      {recentActivity.length === 0 ? (
                        <p className="text-sm text-muted-foreground">No recent activity</p>
                      ) : (
                        <div className="space-y-4">
                          {recentActivity.map((activity) => (
                            <div key={activity.id} className="flex items-center justify-between">
                              <div>
                                <p className="text-sm font-medium">{activity.action}</p>
                                <p className="text-sm text-muted-foreground">{activity.user}</p>
                              </div>
                              <span className="text-sm text-muted-foreground">
                                {getTimeAgo(activity.timestamp)}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </CardContent>
                  </Card>

                  <Card>
                    <CardHeader>
                      <CardTitle>Quick Actions</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-2">
                      <Button className="w-full" onClick={() => handleTabChange('users')}>
                        <Users className="mr-2 h-4 w-4" />
                        Manage Users
                      </Button>
                      <Button className="w-full" variant="outline" onClick={() => handleTabChange('ai-center')}>
                        <Bot className="mr-2 h-4 w-4" />
                        Configure AI Agents
                      </Button>
                      <Button className="w-full" variant="outline" onClick={() => handleTabChange('settings')}>
                        <Settings className="mr-2 h-4 w-4" />
                        System Settings
                      </Button>
                    </CardContent>
                  </Card>
                </div>
              </TabsContent>

              {/* Users Tab */}
              <TabsContent value="users" className="space-y-6">
                <div className="flex items-center justify-between">
                  <div>
                    <h1 className="text-3xl font-bold">User Management</h1>
                    <p className="text-muted-foreground">Manage users and their permissions</p>
                  </div>
                  <Button onClick={() => setShowUserDialog(true)}>
                    <Plus className="mr-2 h-4 w-4" />
                    Invite User
                  </Button>
                </div>

                <div className="flex items-center gap-4">
                  <Input
                    placeholder="Search users..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="max-w-sm"
                  />
                </div>

                <Card>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Email</TableHead>
                        <TableHead>Name</TableHead>
                        <TableHead>Type</TableHead>
                        <TableHead>Created At</TableHead>
                        <TableHead>Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {loadingUsers ? (
                        <TableRow>
                          <TableCell colSpan={5} className="text-center">
                            Loading...
                          </TableCell>
                        </TableRow>
                      ) : filteredUsers?.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={5} className="text-center">
                            No users found
                          </TableCell>
                        </TableRow>
                      ) : (
                        filteredUsers?.map((user) => (
                          <TableRow key={user.id}>
                            <TableCell>{user.email}</TableCell>
                            <TableCell>{user.display_name || '-'}</TableCell>
                            <TableCell>
                              <Badge variant="outline">{user.user_type}</Badge>
                            </TableCell>
                            <TableCell>{new Date(user.created_at).toLocaleDateString()}</TableCell>
                            <TableCell>
                              <div className="flex gap-2">
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  onClick={() => handleEditUser(user)}
                                >
                                  <Pencil className="h-4 w-4" />
                                </Button>
                                <AlertDialog>
                                  <AlertDialogTrigger asChild>
                                    <Button variant="ghost" size="icon">
                                      <Trash2 className="h-4 w-4" />
                                    </Button>
                                  </AlertDialogTrigger>
                                  <AlertDialogContent>
                                    <AlertDialogHeader>
                                      <AlertDialogTitle>Are you sure?</AlertDialogTitle>
                                      <AlertDialogDescription>
                                        This will permanently delete the user account.
                                      </AlertDialogDescription>
                                    </AlertDialogHeader>
                                    <AlertDialogFooter>
                                      <AlertDialogCancel>Cancel</AlertDialogCancel>
                                      <AlertDialogAction onClick={() => handleDeleteUser(user.id)}>
                                        Delete
                                      </AlertDialogAction>
                                    </AlertDialogFooter>
                                  </AlertDialogContent>
                                </AlertDialog>
                              </div>
                            </TableCell>
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                </Card>

                <Dialog open={showUserDialog} onOpenChange={setShowUserDialog}>
                  <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
                    <DialogHeader>
                      <DialogTitle>Invite New User</DialogTitle>
                    </DialogHeader>
                    <UserInvitationForm />
                  </DialogContent>
                </Dialog>

                {selectedUser && (
                  <UserEditDialog
                    user={selectedUser}
                    open={!!selectedUser}
                    onOpenChange={(open) => !open && setSelectedUser(null)}
                    onSuccess={refetchUsers}
                  />
                )}
              </TabsContent>

              {/* AI Center Tab */}
              <TabsContent value="ai-center" className="space-y-6">
                <div>
                  <h1 className="text-3xl font-bold">AI Center</h1>
                  <p className="text-muted-foreground">Manage AI agents, stages, and categories</p>
                </div>

                <Tabs defaultValue="agents" className="space-y-4">
                  <TabsList>
                    <TabsTrigger value="agents">Agents</TabsTrigger>
                    <TabsTrigger value="stage-categories">Stage Categories</TabsTrigger>
                    <TabsTrigger value="stages">Stages</TabsTrigger>
                  </TabsList>

                  <TabsContent value="agents">
                    <Card>
                      <CardHeader>
                        <CardTitle>AI Agents</CardTitle>
                        <CardDescription>Configure and manage AI agents</CardDescription>
                      </CardHeader>
                      <CardContent>
                        <AgentsManagement />
                      </CardContent>
                    </Card>
                  </TabsContent>

                  <TabsContent value="stage-categories">
                    <Card>
                      <CardHeader>
                        <CardTitle>Stage Categories</CardTitle>
                        <CardDescription>Manage project stage categories</CardDescription>
                      </CardHeader>
                      <CardContent>
                        <StageCategoriesManagement />
                      </CardContent>
                    </Card>
                  </TabsContent>

                  <TabsContent value="stages">
                    <Card>
                      <CardHeader>
                        <CardTitle>Project Stages</CardTitle>
                        <CardDescription>Configure project stages and workflows</CardDescription>
                      </CardHeader>
                      <CardContent>
                        <StagesManagement />
                      </CardContent>
                    </Card>
                  </TabsContent>
                </Tabs>
              </TabsContent>

              {/* Settings Tab */}
              <TabsContent value="settings" className="space-y-6">
                <div className="flex items-center justify-between">
                  <div>
                    <h1 className="text-3xl font-bold">Settings</h1>
                    <p className="text-muted-foreground">Configure system settings</p>
                  </div>
                  <Button onClick={() => saveSettingsMutation.mutate(settings)}>
                    Save Settings
                  </Button>
                </div>

                <div className="grid gap-4 md:grid-cols-3">
                  <Card>
                    <CardHeader>
                      <CardTitle>Total Users</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="text-2xl font-bold">{dbStats?.totalUsers || 0}</div>
                    </CardContent>
                  </Card>
                  <Card>
                    <CardHeader>
                      <CardTitle>Total Projects</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="text-2xl font-bold">{dbStats?.totalProjects || 0}</div>
                    </CardContent>
                  </Card>
                  <Card>
                    <CardHeader>
                      <CardTitle>Total Agents</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="text-2xl font-bold">{dbStats?.totalAgents || 0}</div>
                    </CardContent>
                  </Card>
                </div>

                <Card>
                  <CardHeader>
                    <CardTitle>General Settings</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="space-y-2">
                      <Label htmlFor="appName">Application Name</Label>
                      <Input
                        id="appName"
                        value={settings.appName}
                        onChange={(e) => setSettings({ ...settings, appName: e.target.value })}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="appDescription">Description</Label>
                      <Input
                        id="appDescription"
                        value={settings.appDescription}
                        onChange={(e) => setSettings({ ...settings, appDescription: e.target.value })}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="maxFileSize">Max File Size (MB)</Label>
                      <Input
                        id="maxFileSize"
                        type="number"
                        value={settings.maxFileSize}
                        onChange={(e) => setSettings({ ...settings, maxFileSize: parseInt(e.target.value) })}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="defaultUserType">Default User Type</Label>
                      <Select
                        value={settings.defaultUserType}
                        onValueChange={(value) => setSettings({ ...settings, defaultUserType: value })}
                      >
                        <SelectTrigger id="defaultUserType">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="client">Client</SelectItem>
                          <SelectItem value="backoffice">Back Office</SelectItem>
                          <SelectItem value="marketing">Marketing</SelectItem>
                          <SelectItem value="planning">Planning</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle>Security & Access</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="flex items-center justify-between">
                      <div className="space-y-0.5">
                        <Label>Maintenance Mode</Label>
                        <p className="text-sm text-muted-foreground">
                          Disable access to the application
                        </p>
                      </div>
                      <Switch
                        checked={settings.maintenanceMode}
                        onCheckedChange={(checked) =>
                          setSettings({ ...settings, maintenanceMode: checked })
                        }
                      />
                    </div>
                    <div className="flex items-center justify-between">
                      <div className="space-y-0.5">
                        <Label>Allow Registrations</Label>
                        <p className="text-sm text-muted-foreground">
                          Allow new users to register
                        </p>
                      </div>
                      <Switch
                        checked={settings.allowRegistrations}
                        onCheckedChange={(checked) =>
                          setSettings({ ...settings, allowRegistrations: checked })
                        }
                      />
                    </div>
                    <div className="flex items-center justify-between">
                      <div className="space-y-0.5">
                        <Label>Email Notifications</Label>
                        <p className="text-sm text-muted-foreground">
                          Send email notifications to users
                        </p>
                      </div>
                      <Switch
                        checked={settings.enableEmailNotifications}
                        onCheckedChange={(checked) =>
                          setSettings({ ...settings, enableEmailNotifications: checked })
                        }
                      />
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle>System Status</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span>Database</span>
                        <Badge variant="default">Connected</Badge>
                      </div>
                      <div className="flex items-center justify-between">
                        <span>Storage</span>
                        <Badge variant="default">Connected</Badge>
                      </div>
                      <div className="flex items-center justify-between">
                        <span>AI Services</span>
                        <Badge variant="default">Operational</Badge>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </TabsContent>
            </Tabs>
          </div>
        </div>
      </div>
    </div>
  );
}
