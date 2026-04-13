import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { LogOut, LayoutDashboard, Users, Bot, Settings, ArrowLeft, Database, FileText, Brain, FolderKanban, Shield, Save } from 'lucide-react';
import { Textarea } from '@/components/ui/textarea';
import { supabase } from '@/integrations/supabase/client';
import PermissionsModal from '@/components/admin/PermissionsModal';
import { useSecureAuth } from '@/hooks/useSecureAuth';
import { useUserProfile } from '@/hooks/useUserProfile';
import { UserType } from '@/lib/types/userTypes';

// Import the content components (without AdminLayout wrapper)
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useQuery, useMutation } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Input } from '@/components/ui/input';
import UserInvitationForm from '@/components/admin/UserInvitationForm';
import UserEditDialog from '@/components/admin/UserEditDialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { Pencil, Trash2, Plus } from 'lucide-react';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import { AgentsManagement } from '@/components/ai-center/AgentsManagement';
import { MethodologiesView } from '@/components/ai-center/MethodologiesView';
import { entityApi } from '@/lib/secureClient';
import { ProjectTypesManagement } from '@/components/admin/ProjectTypesManagement';
import { ClientsManagement } from '@/components/admin/ClientsManagement';
import { SectorsManagement } from '@/components/admin/SectorsManagement';
import { AuthLogsManagement } from '@/components/admin/AuthLogsManagement';
import { ProjectsManagement } from '@/components/admin/ProjectsManagement';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
interface User {
  id: string;
  email: string;
  display_name: string | null;
  user_role: 'admin' | 'c_level' | 'pm_po' | 'especialista';
  created_at: string;
  foto_perfil?: string | null;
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
function ChatPromptSection() {
  const [chatPrompt, setChatPrompt] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const load = async () => {
      try {
        const { data, error } = await supabase
          .from('system_settings')
          .select('value')
          .eq('key', 'chat_system_prompt')
          .maybeSingle();
        if (data?.value) setChatPrompt(data.value);
      } catch (err) {
        console.error('Error loading chat prompt:', err);
      } finally {
        setLoaded(true);
      }
    };
    load();
  }, []);

  const savePrompt = async () => {
    setIsSaving(true);
    try {
      const { error } = await supabase
        .from('system_settings')
        .upsert({ key: 'chat_system_prompt', value: chatPrompt }, { onConflict: 'key' });
      if (error) throw error;
      toast.success('Prompt do chat salvo com sucesso');
    } catch (err: any) {
      toast.error(err.message || 'Falha ao salvar prompt');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Bot className="h-5 w-5" />
          Prompt dos Chats com IA
        </CardTitle>
        <CardDescription>
          Configure o prompt base para todos os chats com IA da plataforma
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="chatPrompt">System Prompt Personalizado</Label>
          <p className="text-sm text-muted-foreground">
            Este prompt será aplicado a todas as interações dos chats com IA.
            Deixe vazio para usar o prompt padrão.
          </p>
          <Textarea
            id="chatPrompt"
            value={chatPrompt}
            onChange={(e) => setChatPrompt(e.target.value)}
            placeholder="Ex: Você é um assistente da nossa empresa. Sempre responda em Português e siga nossas diretrizes de marca..."
            rows={8}
            className="font-mono text-sm"
          />
        </div>
        <Button onClick={savePrompt} disabled={isSaving}>
          <Save className="mr-2 h-4 w-4" />
          {isSaving ? 'Salvando...' : 'Salvar Prompt'}
        </Button>
      </CardContent>
    </Card>
  );
}

export default function Admin() {
  const { signOut } = useSecureAuth();
  const navigate = useNavigate();
  const { profile, loading: profileLoading } = useUserProfile();
  const [activeTab, setActiveTab] = useState('dashboard');
  const [profileData, setProfileData] = useState({
    display_name: '',
    email: ''
  });

  // Users state
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedUser, setSelectedUser] = useState<User | null>(null);
  const [showUserDialog, setShowUserDialog] = useState(false);
  const [isPermissionsModalOpen, setIsPermissionsModalOpen] = useState(false);

  // Settings state - profile form
  const updateProfileMutation = useMutation({
    mutationFn: async (data: { display_name: string; email: string }) => {
      if (!profile?.id) throw new Error('No user profile');
      
      // profiles-api expects camelCase keys (displayName, fotoPerfil, userRole, etc.)
      // and does not support updating email (email is managed by Supabase Auth).
      const { error } = await entityApi.profiles.update(profile.id, {
        displayName: data.display_name,
      });
      
      if (error) throw new Error(error.message);
    },
    onSuccess: () => {
      toast.success('Profile updated successfully');
    },
    onError: (error) => {
      console.error('Error updating profile:', error);
      toast.error('Failed to update profile');
    }
  });

  // Use React Query for dashboard data via Entity API - directly use query data, no local state duplication
  const { data: dashboardData, isLoading: loadingDashboard, error: dashboardError } = useQuery({
    queryKey: ['admin-dashboard-stats'],
    queryFn: async () => {
      console.log('[Admin] Fetching dashboard stats...');
      const { data, error } = await entityApi.settings.getDashboardStats();
      
      if (error) {
        console.error('[Admin] Dashboard stats error:', error);
        throw new Error(error.message);
      }
      
      console.log('[Admin] Dashboard stats received:', data);
      
      return {
        stats: data?.stats || { totalUsers: 0, activeAgents: 0, totalProjects: 0, pendingRequests: 0 },
        activities: data?.activities || []
      };
    },
    enabled: activeTab === 'dashboard',
    staleTime: 2 * 60 * 1000, // Cache for 2 minutes
  });

  // Derive stats and activity directly from query data (no useEffect needed)
  const stats: DashboardStats = dashboardData?.stats || {
    totalUsers: 0,
    activeAgents: 0,
    totalProjects: 0,
    pendingRequests: 0
  };
  const recentActivity: RecentActivity[] = dashboardData?.activities || [];

  // Users queries via Entity API
  const {
    data: users,
    isLoading: loadingUsers,
    refetch: refetchUsers,
    error: usersError
  } = useQuery({
    queryKey: ['admin-users'],
    queryFn: async () => {
      console.log('[Admin] Fetching all users with pagination...');
      const allUsers: any[] = [];
      let page = 1;
      const limit = 100;
      let hasMore = true;

      while (hasMore) {
        const { data, error } = await entityApi.profiles.list({ page, limit });
        if (error) {
          console.error('[Admin] Users error:', error);
          throw new Error(error.message);
        }
        const result = data as any;
        const usersList = result?.data || result || [];
        allUsers.push(...usersList);

        const pagination = result?.pagination;
        if (pagination && page < pagination.totalPages) {
          page++;
        } else {
          hasMore = false;
        }
      }

      console.log(`[Admin] Total users fetched: ${allUsers.length}`);
      return allUsers.map(user => ({
        ...user,
        user_role: user.user_role || 'especialista'
      })) as User[];
    }
  });
  const deleteUserMutation = useMutation({
    mutationFn: async (userId: string) => {
      // Keyless delete via profiles-api (sends x-opaque-token / x-csrf-token automatically)
      const { error } = await entityApi.call('profiles-api', 'deletar_usuario', { userId });
      if (error) throw new Error(error.message || 'Failed to delete user');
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
            <Button variant={activeTab === 'projects' ? 'default' : 'ghost'} className="w-full justify-start" onClick={() => handleTabChange('projects')}>
              <FolderKanban className="mr-2 h-4 w-4" />
              Projects
            </Button>
            <Button variant={activeTab === 'data' ? 'default' : 'ghost'} className="w-full justify-start" onClick={() => handleTabChange('data')}>
              <Database className="mr-2 h-4 w-4" />
              Data Management
            </Button>
            <Button variant={activeTab === 'auth-logs' ? 'default' : 'ghost'} className="w-full justify-start" onClick={() => handleTabChange('auth-logs')}>
              <FileText className="mr-2 h-4 w-4" />
              Auth Logs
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

                {dashboardError ? (
                  <div className="rounded-md border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
                    Error loading dashboard: {(dashboardError as any)?.message || 'Unknown error'}
                  </div>
                ) : loadingDashboard ? <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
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
                  <div className="flex gap-2">
                    <Button variant="outline" onClick={() => setIsPermissionsModalOpen(true)}>
                      <Shield className="mr-2 h-4 w-4" />
                      Permissions
                    </Button>
                    <Button onClick={() => setShowUserDialog(true)}>
                      <Plus className="mr-2 h-4 w-4" />
                      Invite User
                    </Button>
                  </div>
                </div>

                <div className="flex items-center gap-4">
                  <Input placeholder="Search users..." value={searchTerm} onChange={e => setSearchTerm(e.target.value)} className="max-w-sm" />
                </div>

                <Card>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>User</TableHead>
                        <TableHead>Type</TableHead>
                        <TableHead>Created At</TableHead>
                        <TableHead>Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {loadingUsers ? <TableRow>
                          <TableCell colSpan={4} className="text-center">
                            Loading...
                          </TableCell>
                        </TableRow> : filteredUsers?.length === 0 ? <TableRow>
                          <TableCell colSpan={4} className="text-center">
                            No users found
                          </TableCell>
                        </TableRow> : filteredUsers?.map(user => <TableRow key={user.id}>
                            <TableCell>
                              <div className="flex items-center gap-3">
                                <Avatar className="h-9 w-9 border border-border shrink-0">
                                  <AvatarImage src={user.foto_perfil || undefined} alt={user.display_name || ''} />
                                  <AvatarFallback className="text-xs font-bold bg-muted text-muted-foreground">
                                    {(user.display_name || user.email || '?').split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2)}
                                  </AvatarFallback>
                                </Avatar>
                                <div className="min-w-0">
                                  <div className="font-medium truncate">{user.display_name || 'No name'}</div>
                                  <div className="text-sm text-muted-foreground truncate">{user.email}</div>
                                </div>
                              </div>
                            </TableCell>
                            <TableCell>
                              <Badge variant="outline">{user.user_role}</Badge>
                            </TableCell>
                            <TableCell>
                              {(() => {
                                const d = user.created_at ? new Date(user.created_at) : null;
                                return d && !Number.isNaN(d.getTime()) ? d.toLocaleDateString() : '-';
                              })()}
                            </TableCell>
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
                                      <AlertDialogTitle>Tem certeza?</AlertDialogTitle>
                                      <AlertDialogDescription>
                                        Esta ação irá deletar permanentemente a conta do usuário.
                                      </AlertDialogDescription>
                                    </AlertDialogHeader>
                                    <AlertDialogFooter>
                                      <AlertDialogCancel>Cancelar</AlertDialogCancel>
                                      <AlertDialogAction onClick={() => handleDeleteUser(user.id)}>
                                        Deletar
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
                <PermissionsModal open={isPermissionsModalOpen} onOpenChange={setIsPermissionsModalOpen} />
              </TabsContent>

              {/* AI Center Tab */}
              <TabsContent value="ai-center" className="space-y-6">
                <div>
                  <h1 className="text-3xl font-bold flex items-center gap-3">
                    <Brain className="w-8 h-8" />
                    AI Center
                  </h1>
                  <p className="text-muted-foreground">
                    Manage methodologies, stages and AI agents in a unified hierarchy
                  </p>
                </div>

                <MethodologiesView />
              </TabsContent>

              {/* Projects Tab */}
              <TabsContent value="projects" className="space-y-6">
                <ProjectsManagement />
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

              {/* Auth Logs Tab */}
              <TabsContent value="auth-logs" className="space-y-6">
                <AuthLogsManagement />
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
                        <Label>Papel do Usuário</Label>
                        <div className="flex items-center gap-2">
                          <Badge variant="outline">{profile?.user_role || 'especialista'}</Badge>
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

                {/* Chat AI Prompt Section */}
                <ChatPromptSection />
              </TabsContent>
            </Tabs>
          </div>
        </div>
      </div>
    </div>;
}