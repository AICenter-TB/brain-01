import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { LogOut, LayoutDashboard, Users, Bot, Settings, ArrowLeft, CheckSquare, Database } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { useUserProfile } from '@/hooks/useUserProfile';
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
import { StageCompletionRequests } from '@/components/admin/StageCompletionRequests';
import { ProjectTypesManagement } from '@/components/admin/ProjectTypesManagement';
import { ClientsManagement } from '@/components/admin/ClientsManagement';
import { SectorsManagement } from '@/components/admin/SectorsManagement';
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
  roles: Array<{
    role: string;
  }>;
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
  const {
    signOut
  } = useAuth();
  const navigate = useNavigate();
  const { profile, loading: profileLoading } = useUserProfile();
  const [activeTab, setActiveTab] = useState('dashboard');
  const [profileData, setProfileData] = useState({
    display_name: '',
    email: ''
  });

  // Dashboard state
  const [stats, setStats] = useState<DashboardStats>({
    totalUsers: 0,
    activeAgents: 0,
    totalProjects: 0,
    pendingRequests: 0
  });
  const [recentActivity, setRecentActivity] = useState<RecentActivity[]>([]);

  // Users state
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedUser, setSelectedUser] = useState<User | null>(null);
  const [showUserDialog, setShowUserDialog] = useState(false);

  // Settings state - profile form
  const updateProfileMutation = useMutation({
    mutationFn: async (data: { display_name: string; email: string }) => {
      if (!profile?.id) throw new Error('No user profile');
      
      const { error } = await supabase
        .from('profiles')
        .update({
          display_name: data.display_name,
          email: data.email
        })
        .eq('id', profile.id);
      
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success('Profile updated successfully');
    },
    onError: (error) => {
      console.error('Error updating profile:', error);
      toast.error('Failed to update profile');
    }
  });

  // Use React Query for dashboard data
  const { data: dashboardData, isLoading: loadingDashboard } = useQuery({
    queryKey: ['admin-dashboard-stats'],
    queryFn: async () => {
      const [usersResult, agentsResult, projectsResult, activeAgentsResult, activitiesResult] = await Promise.all([
        supabase.from('profiles').select('id', { count: 'exact', head: true }),
        supabase.from('agents').select('id', { count: 'exact', head: true }),
        supabase.from('projects').select('id', { count: 'exact', head: true }),
        supabase.from('agents').select('id').eq('status', 'available'),
        supabase.from('profiles').select('id, email, created_at').order('created_at', { ascending: false }).limit(5)
      ]);

      const stats = {
        totalUsers: usersResult.count || 0,
        activeAgents: activeAgentsResult.data?.length || 0,
        totalProjects: projectsResult.count || 0,
        pendingRequests: 0
      };

      const activities = activitiesResult.data?.map((activity: any) => ({
        id: activity.id,
        action: 'User registered',
        user: activity.email || 'Unknown',
        timestamp: activity.created_at
      })) || [];

      return { stats, activities };
    },
    enabled: activeTab === 'dashboard',
    staleTime: 2 * 60 * 1000, // Cache for 2 minutes
  });

  // Update local state when query data changes
  useEffect(() => {
    if (dashboardData) {
      setStats(dashboardData.stats);
      setRecentActivity(dashboardData.activities);
    }
  }, [dashboardData]);

  // Users queries
  const {
    data: users,
    isLoading: loadingUsers,
    refetch: refetchUsers
  } = useQuery({
    queryKey: ['admin-users'],
    queryFn: async () => {
      const {
        data,
        error
      } = await supabase.from('profiles').select('id, email, display_name, user_type, created_at').order('created_at', {
        ascending: false
      });
      if (error) throw error;
      return data?.map(user => ({
        ...user,
        roles: []
      })) as User[];
    }
  });
  const deleteUserMutation = useMutation({
    mutationFn: async (userId: string) => {
      const {
        error
      } = await supabase.from('profiles').delete().eq('id', userId);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success('User deleted successfully');
      refetchUsers();
    },
    onError: error => {
      console.error('Error deleting user:', error);
      toast.error('Failed to delete user');
    }
  });

  // Load profile data when available
  useEffect(() => {
    if (profile) {
      setProfileData({
        display_name: profile.display_name || '',
        email: profile.email || ''
      });
    }
  }, [profile]);

  // Handle tab changes
  const handleTabChange = (value: string) => {
    setActiveTab(value);
  };
  const filteredUsers = users?.filter(user => user.email.toLowerCase().includes(searchTerm.toLowerCase()));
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
  const dashboardStats = [{
    name: 'Total Users',
    value: stats.totalUsers,
    icon: Users
  }, {
    name: 'Active Agents',
    value: stats.activeAgents,
    icon: Bot
  }, {
    name: 'Total Projects',
    value: stats.totalProjects,
    icon: LayoutDashboard
  }, {
    name: 'Pending Requests',
    value: stats.pendingRequests,
    icon: Settings
  }];
  return <div className="min-h-screen bg-background">
      <div className="flex">
        {/* Sidebar */}
        <div className="w-64 bg-card border-r min-h-screen relative flex flex-col">
          <div className="flex h-16 items-center border-b px-6 gap-3">
            <Button 
              variant="ghost" 
              size="icon"
              onClick={() => navigate('/')}
              title="Back to Home"
              className="h-8 w-8"
            >
              <ArrowLeft className="h-4 w-4" />
            </Button>
            <h2 className="text-lg font-semibold">Admin Panel</h2>
          </div>
          <nav className="space-y-2 p-4 flex-1">
            <Button variant={activeTab === 'dashboard' ? 'default' : 'ghost'} className="w-full justify-start" onClick={() => handleTabChange('dashboard')}>
              <LayoutDashboard className="mr-2 h-4 w-4" />
              Dashboard
            </Button>
            <Button variant={activeTab === 'users' ? 'default' : 'ghost'} className="w-full justify-start" onClick={() => handleTabChange('users')}>
              <Users className="mr-2 h-4 w-4" />
              Users
            </Button>
            <Button variant={activeTab === 'ai-center' ? 'default' : 'ghost'} className="w-full justify-start" onClick={() => handleTabChange('ai-center')}>
              <Bot className="mr-2 h-4 w-4" />
              AI Center
            </Button>
            <Button variant={activeTab === 'requests' ? 'default' : 'ghost'} className="w-full justify-start" onClick={() => handleTabChange('requests')}>
              <CheckSquare className="mr-2 h-4 w-4" />
              Requests
            </Button>
            <Button variant={activeTab === 'data' ? 'default' : 'ghost'} className="w-full justify-start" onClick={() => handleTabChange('data')}>
              <Database className="mr-2 h-4 w-4" />
              Data Management
            </Button>
            <Button variant={activeTab === 'settings' ? 'default' : 'ghost'} className="w-full justify-start" onClick={() => handleTabChange('settings')}>
              <Settings className="mr-2 h-4 w-4" />
              Settings
            </Button>
          </nav>
          
          {/* Logout button at bottom */}
          <div className="p-4 mt-auto">
            <Button
              variant="outline"
              className="w-full justify-start"
              onClick={() => signOut()}
            >
              <LogOut className="mr-2 h-4 w-4" />
              Logout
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

                {loadingDashboard ? <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
                    {[1, 2, 3, 4].map(i => <Card key={i}>
                        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                          <div className="h-4 w-20 bg-muted animate-pulse rounded" />
                        </CardHeader>
                        <CardContent>
                          <div className="h-8 w-16 bg-muted animate-pulse rounded" />
                        </CardContent>
                      </Card>)}
                  </div> : <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
                    {dashboardStats.map(stat => {
                  const Icon = stat.icon;
                  return <Card key={stat.name}>
                          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                            <CardTitle className="text-sm font-medium">{stat.name}</CardTitle>
                            <Icon className="h-4 w-4 text-muted-foreground" />
                          </CardHeader>
                          <CardContent>
                            <div className="text-2xl font-bold">{stat.value}</div>
                          </CardContent>
                        </Card>;
                })}
                  </div>}

                <div className="grid gap-4 md:grid-cols-2">
                  <Card>
                    <CardHeader>
                      <CardTitle>Recent Activity</CardTitle>
                    </CardHeader>
                    <CardContent>
                      {recentActivity.length === 0 ? <p className="text-sm text-muted-foreground">No recent activity</p> : <div className="space-y-4">
                          {recentActivity.map(activity => <div key={activity.id} className="flex items-center justify-between">
                              <div>
                                <p className="text-sm font-medium">{activity.action}</p>
                                <p className="text-sm text-muted-foreground">{activity.user}</p>
                              </div>
                              <span className="text-sm text-muted-foreground">
                                {getTimeAgo(activity.timestamp)}
                              </span>
                            </div>)}
                        </div>}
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
                  <Input placeholder="Search users..." value={searchTerm} onChange={e => setSearchTerm(e.target.value)} className="max-w-sm" />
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
                      {loadingUsers ? <TableRow>
                          <TableCell colSpan={5} className="text-center">
                            Loading...
                          </TableCell>
                        </TableRow> : filteredUsers?.length === 0 ? <TableRow>
                          <TableCell colSpan={5} className="text-center">
                            No users found
                          </TableCell>
                        </TableRow> : filteredUsers?.map(user => <TableRow key={user.id}>
                            <TableCell>{user.email}</TableCell>
                            <TableCell>{user.display_name || '-'}</TableCell>
                            <TableCell>
                              <Badge variant="outline">{user.user_type}</Badge>
                            </TableCell>
                            <TableCell>{new Date(user.created_at).toLocaleDateString()}</TableCell>
                            <TableCell>
                              <div className="flex gap-2">
                                <Button variant="ghost" size="icon" onClick={() => handleEditUser(user)}>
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
                          </TableRow>)}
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

                {selectedUser && <UserEditDialog user={selectedUser} open={!!selectedUser} onOpenChange={open => !open && setSelectedUser(null)} onSuccess={refetchUsers} />}
              </TabsContent>

              {/* AI Center Tab */}
              <TabsContent value="ai-center" className="space-y-6">
                <div>
                  <h1 className="text-3xl font-bold">AI Center</h1>
                  <p className="text-muted-foreground">Manage AI agents, stages, and categories</p>
                </div>

                <Tabs defaultValue="stages" className="space-y-4">
                  <TabsList>
                    <TabsTrigger value="stages">Stages</TabsTrigger>
                    <TabsTrigger value="agents">Agents</TabsTrigger>
                    <TabsTrigger value="stage-categories">Stage Categories</TabsTrigger>
                  </TabsList>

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
                </Tabs>
              </TabsContent>

              {/* Requests Tab */}
              <TabsContent value="requests" className="space-y-6">
                <div>
                  <h1 className="text-3xl font-bold">Stage Completion Requests</h1>
                  <p className="text-muted-foreground">Review and approve stage completion requests</p>
                </div>

                <StageCompletionRequests />
              </TabsContent>

              {/* Data Management Tab */}
              <TabsContent value="data" className="space-y-6">
                <div>
                  <h1 className="text-3xl font-bold">Data Management</h1>
                  <p className="text-muted-foreground">Manage project types, clients, and sectors</p>
                </div>

                <Tabs defaultValue="project-types" className="space-y-4">
                  <TabsList>
                    <TabsTrigger value="project-types">Project Types</TabsTrigger>
                    <TabsTrigger value="clients">Clients</TabsTrigger>
                    <TabsTrigger value="sectors">Sectors</TabsTrigger>
                  </TabsList>

                  <TabsContent value="project-types">
                    <Card>
                      <CardHeader>
                        <CardTitle>Project Types</CardTitle>
                        <CardDescription>Manage project type options</CardDescription>
                      </CardHeader>
                      <CardContent>
                        <ProjectTypesManagement />
                      </CardContent>
                    </Card>
                  </TabsContent>

                  <TabsContent value="clients">
                    <Card>
                      <CardHeader>
                        <CardTitle>Clients</CardTitle>
                        <CardDescription>Manage client list</CardDescription>
                      </CardHeader>
                      <CardContent>
                        <ClientsManagement />
                      </CardContent>
                    </Card>
                  </TabsContent>

                  <TabsContent value="sectors">
                    <Card>
                      <CardHeader>
                        <CardTitle>Sectors/Industries</CardTitle>
                        <CardDescription>Manage sector options</CardDescription>
                      </CardHeader>
                      <CardContent>
                        <SectorsManagement />
                      </CardContent>
                    </Card>
                  </TabsContent>
                </Tabs>
              </TabsContent>

              {/* Settings Tab - User Profile */}
              <TabsContent value="settings" className="space-y-6">
                <div>
                  <h1 className="text-3xl font-bold">Perfil do Usuário</h1>
                  <p className="text-muted-foreground">Edite suas informações pessoais</p>
                </div>

                {profileLoading ? (
                  <Card>
                    <CardContent className="p-6">
                      <div className="space-y-4">
                        <div className="h-4 w-32 bg-muted animate-pulse rounded" />
                        <div className="h-10 w-full bg-muted animate-pulse rounded" />
                        <div className="h-4 w-32 bg-muted animate-pulse rounded" />
                        <div className="h-10 w-full bg-muted animate-pulse rounded" />
                      </div>
                    </CardContent>
                  </Card>
                ) : (
                  <Card>
                    <CardHeader>
                      <CardTitle>Informações do Perfil</CardTitle>
                      <CardDescription>
                        Atualize seu nome de exibição e email
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      <div className="space-y-2">
                        <Label htmlFor="displayName">Nome de Exibição</Label>
                        <Input
                          id="displayName"
                          value={profileData.display_name}
                          onChange={(e) =>
                            setProfileData({
                              ...profileData,
                              display_name: e.target.value
                            })
                          }
                          placeholder="Seu nome"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="email">Email</Label>
                        <Input
                          id="email"
                          type="email"
                          value={profileData.email}
                          onChange={(e) =>
                            setProfileData({
                              ...profileData,
                              email: e.target.value
                            })
                          }
                          placeholder="seu@email.com"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label>Tipo de Usuário</Label>
                        <div className="flex items-center gap-2">
                          <Badge variant="outline">{profile?.user_type}</Badge>
                          <Badge variant="secondary">{profile?.system_role}</Badge>
                        </div>
                      </div>
                      <Button
                        onClick={() => updateProfileMutation.mutate(profileData)}
                        disabled={updateProfileMutation.isPending}
                      >
                        {updateProfileMutation.isPending ? 'Salvando...' : 'Salvar Alterações'}
                      </Button>
                    </CardContent>
                  </Card>
                )}
              </TabsContent>
            </Tabs>
          </div>
        </div>
      </div>
    </div>;
}