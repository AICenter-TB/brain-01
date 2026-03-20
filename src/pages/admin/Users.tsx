import { useState, useMemo, useEffect, useCallback } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import { supabase } from '@/integrations/supabase/client';
import AdminLayout from '@/components/admin/AdminLayout';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { 
  Table, 
  TableBody, 
  TableCell, 
  TableHead, 
  TableHeader, 
  TableRow 
} from '@/components/ui/table';
import { 
  Dialog, 
  DialogContent, 
  DialogHeader, 
  DialogTitle, 
  DialogTrigger 
} from '@/components/ui/dialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { UserPlus, Edit, Trash2, Search, Shield } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import UserEditDialog from '@/components/admin/UserEditDialog';
import UserInvitationForm from '@/components/admin/UserInvitationForm';
import PermissionsModal from '@/components/admin/PermissionsModal';
import { UserRole, PERMISSION_GROUPS, USER_ROLE_LABELS } from '@/lib/types/permissions';
import { entityApi } from '@/lib/secureClient';
import { useAuth } from '@/hooks/useAuth';
import { 
  useAllPermissionOverrides, 
  useTogglePermissionOverride,
  getEffectiveGroups 
} from '@/hooks/usePermissionOverrides';

interface User {
  id: string;
  email: string;
  display_name: string | null;
  user_role: UserRole;
  created_at: string;
  foto_perfil?: string | null;
}

export default function AdminUsers() {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedUser, setSelectedUser] = useState<User | null>(null);
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
  const [isInviteDialogOpen, setIsInviteDialogOpen] = useState(false);
  const [userToDelete, setUserToDelete] = useState<string | null>(null);
  const [isPermissionsModalOpen, setIsPermissionsModalOpen] = useState(false);
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { user: currentUser } = useAuth();

  const { data: users, isLoading } = useQuery({
    queryKey: ['admin-users'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('profiles')
        .select('id, email, display_name, user_role, created_at, foto_perfil')
        .order('created_at', { ascending: false });

      if (error) throw error;
      return (data || []).map(user => ({
        ...user,
        user_role: user.user_role || 'especialista'
      })) as User[];
    }
  });

  const { data: allOverrides = {} } = useAllPermissionOverrides();
  const toggleMutation = useTogglePermissionOverride();

  const deleteUserMutation = useMutation({
    mutationFn: async (userId: string) => {
      const { data, error } = await entityApi.call('profiles-api', 'deletar_usuario', { userId });
      if (error) throw new Error(error.message || 'Failed to delete user');
      return data;
    },
    onSuccess: () => {
      toast({ title: "Sucesso", description: "Usuário deletado com sucesso" });
      queryClient.invalidateQueries({ queryKey: ['admin-users'] });
    },
    onError: (error: any) => {
      toast({ title: "Erro", description: error.message || "Falha ao deletar usuário", variant: "destructive" });
    }
  });

  // Debounce search term by 300ms
  const [debouncedSearch, setDebouncedSearch] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(searchTerm), 300);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  // Auto-close invite dialog when user is created
  const handleCloseInviteDialog = useCallback(() => {
    setIsInviteDialogOpen(false);
  }, []);

  useEffect(() => {
    window.addEventListener('close-invite-dialog', handleCloseInviteDialog);
    return () => window.removeEventListener('close-invite-dialog', handleCloseInviteDialog);
  }, [handleCloseInviteDialog]);

  const filteredUsers = useMemo(() => 
    users?.filter(user =>
      user.email?.toLowerCase().includes(debouncedSearch.toLowerCase()) ||
      user.display_name?.toLowerCase().includes(debouncedSearch.toLowerCase())
    ) || [],
    [users, debouncedSearch]
  );

  const handleTogglePermission = (userId: string, userRole: UserRole, groupKey: string, currentValue: boolean) => {
    toggleMutation.mutate(
      { userId, permissionGroup: groupKey, enabled: !currentValue },
      {
        onError: (error: any) => {
          toast({ title: "Erro", description: error.message || "Falha ao alterar permissão", variant: "destructive" });
        }
      }
    );
  };

  const handleEditUser = (user: User) => {
    setSelectedUser(user);
    setIsEditDialogOpen(true);
  };

  const handleDeleteUser = (userId: string) => {
    // Prevent self-deletion
    if (userId === currentUser?.id) {
      toast({ title: "Error", description: "You cannot delete your own account", variant: "destructive" });
      return;
    }
    // Prevent deleting the last admin
    const adminUsers = users?.filter(u => u.user_role === 'admin') || [];
    const isTargetAdmin = adminUsers.some(u => u.id === userId);
    if (isTargetAdmin && adminUsers.length <= 1) {
      toast({ title: "Error", description: "Cannot delete the last admin user", variant: "destructive" });
      return;
    }
    setUserToDelete(userId);
  };

  const confirmDelete = () => {
    if (userToDelete) {
      deleteUserMutation.mutate(userToDelete);
      setUserToDelete(null);
    }
  };

  return (
    <AdminLayout>
      <div className="space-y-6">
        <div className="flex justify-between items-center">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">Users Management</h1>
            <p className="text-muted-foreground">
              Manage users and their permission levels
            </p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => setIsPermissionsModalOpen(true)}>
              <Shield className="mr-2 h-4 w-4" />
              Permissions
            </Button>
            <Dialog open={isInviteDialogOpen} onOpenChange={setIsInviteDialogOpen}>
              <DialogTrigger asChild>
                <Button>
                  <UserPlus className="mr-2 h-4 w-4" />
                  Criar Usuário
                </Button>
              </DialogTrigger>
              <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
                <DialogHeader>
                  <DialogTitle>Criar Novo Usuário</DialogTitle>
                </DialogHeader>
                <UserInvitationForm />
              </DialogContent>
            </Dialog>
          </div>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Admin Users</CardTitle>
            <div className="flex items-center space-x-2">
              <Search className="h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search users..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="max-w-sm"
              />
            </div>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="text-center py-8">Loading users...</div>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="min-w-[200px]">Admin Users</TableHead>
                      <TableHead className="min-w-[180px]">E-mail</TableHead>
                      {PERMISSION_GROUPS.map((group) => (
                        <TableHead key={group.key} className="text-center min-w-[100px] text-xs">
                          {group.label}
                        </TableHead>
                      ))}
                      <TableHead className="text-center min-w-[100px]">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredUsers.map((user) => {
                      const userOverrides = allOverrides[user.id] || {};
                      const effective = getEffectiveGroups(user.user_role, userOverrides);

                      return (
                        <TableRow key={user.id}>
                          <TableCell>
                            <div className="flex items-center gap-3">
                              <Avatar className="h-8 w-8 border border-border shrink-0">
                                <AvatarImage src={user.foto_perfil || undefined} alt={user.display_name || ''} />
                                <AvatarFallback className="text-xs font-bold bg-muted text-muted-foreground">
                                  {(user.display_name || user.email || '?').split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2)}
                                </AvatarFallback>
                              </Avatar>
                              <div className="min-w-0">
                                <div className="font-medium text-sm truncate">
                                  {user.display_name || 'No name'}
                                </div>
                                <Badge variant="outline" className="text-[10px] px-1.5 py-0">
                                  {USER_ROLE_LABELS[user.user_role] || user.user_role}
                                </Badge>
                              </div>
                            </div>
                          </TableCell>
                          <TableCell>
                            <span className="text-sm text-muted-foreground truncate block max-w-[180px]">
                              {user.email}
                            </span>
                          </TableCell>
                          {PERMISSION_GROUPS.map((group) => {
                            const isOn = effective[group.key] ?? false;
                            return (
                              <TableCell key={group.key} className="text-center">
                                <Switch
                                  checked={isOn}
                                  onCheckedChange={() => handleTogglePermission(user.id, user.user_role, group.key, isOn)}
                                  disabled={toggleMutation.isPending}
                                  className="data-[state=checked]:bg-emerald-500 data-[state=unchecked]:bg-destructive/60"
                                />
                              </TableCell>
                            );
                          })}
                          <TableCell>
                            <div className="flex justify-center space-x-1">
                              <Button variant="outline" size="sm" onClick={() => handleEditUser(user)}>
                                <Edit className="h-4 w-4" />
                              </Button>
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => handleDeleteUser(user.id)}
                                className="text-destructive hover:text-destructive"
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Legend */}
        <Card>
          <CardContent className="pt-6">
            <h3 className="text-sm font-semibold mb-3">Legend — Permission Groups</h3>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {PERMISSION_GROUPS.map((group) => (
                <div key={group.key} className="flex items-start gap-2">
                  <Badge variant="secondary" className="text-[10px] shrink-0 mt-0.5">{group.label}</Badge>
                  <span className="text-xs text-muted-foreground">{group.description}</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        {selectedUser && (
          <UserEditDialog
            user={selectedUser}
            open={isEditDialogOpen}
            onOpenChange={setIsEditDialogOpen}
            onSuccess={() => {
              setIsEditDialogOpen(false);
              queryClient.invalidateQueries({ queryKey: ['admin-users'] });
            }}
          />
        )}

        <PermissionsModal open={isPermissionsModalOpen} onOpenChange={setIsPermissionsModalOpen} />

        <AlertDialog open={!!userToDelete} onOpenChange={() => setUserToDelete(null)}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Tem certeza?</AlertDialogTitle>
              <AlertDialogDescription>
                Você realmente deseja deletar este usuário? Esta ação não pode ser desfeita.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancelar</AlertDialogCancel>
              <AlertDialogAction onClick={confirmDelete}>Deletar</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </AdminLayout>
  );
}
