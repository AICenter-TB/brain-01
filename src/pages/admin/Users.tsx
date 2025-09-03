import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import { supabase } from '@/integrations/supabase/client';
import { UserPlus, Trash2, Mail, Calendar, Users } from 'lucide-react';
import UserInvitationForm from '@/components/admin/UserInvitationForm';
import { invitationService, PendingInvitation } from '@/lib/services/invitationService';

interface User {
  id: string;
  email: string;
  display_name: string;
  created_at: string;
  user_roles: { role: string }[];
  project_roles: { role: string }[];
}

export default function AdminUsers() {
  const [users, setUsers] = useState<User[]>([]);
  const [pendingInvitations, setPendingInvitations] = useState<PendingInvitation[]>([]);
  const [loading, setLoading] = useState(true);
  const [invitationsLoading, setInvitationsLoading] = useState(true);
  const { toast } = useToast();

  const fetchUsers = async () => {
    try {
      setLoading(true);
      const { data, error } = await supabase
        .from('profiles')
        .select(`
          id, 
          email, 
          display_name, 
          created_at
        `)
        .order('created_at', { ascending: false });

      if (error) {
        console.error('Error fetching users:', error);
        toast({
          title: "Erro ao carregar usuários",
          description: error.message,
          variant: "destructive"
        });
      } else {
        // Fetch additional role data for each user
        const usersWithRoles = await Promise.all(
          (data || []).map(async (user) => {
            const { data: userRoles } = await supabase
              .from('user_roles')
              .select('role')
              .eq('user_id', user.id);

            const { data: projectRoles } = await supabase
              .from('project_roles')
              .select('role')
              .eq('user_id', user.id);

            return {
              ...user,
              user_roles: userRoles || [],
              project_roles: projectRoles || []
            };
          })
        );
        setUsers(usersWithRoles);
      }
    } catch (error) {
      console.error('Error in fetchUsers:', error);
    } finally {
      setLoading(false);
    }
  };

  const fetchPendingInvitations = async () => {
    try {
      setInvitationsLoading(true);
      const invitations = await invitationService.getPendingInvitations();
      setPendingInvitations(invitations);
    } catch (error) {
      console.error('Error fetching invitations:', error);
    } finally {
      setInvitationsLoading(false);
    }
  };

  const handleCancelInvitation = async (invitationId: string) => {
    const result = await invitationService.cancelInvitation(invitationId);
    
    if (result.success) {
      toast({
        title: "Convite cancelado",
        description: "O convite foi cancelado com sucesso."
      });
      fetchPendingInvitations();
    } else {
      toast({
        title: "Erro ao cancelar convite",
        description: result.error,
        variant: "destructive"
      });
    }
  };

  const handleResendInvitation = async (invitationId: string) => {
    const result = await invitationService.resendInvitation(invitationId);
    
    if (result.success) {
      toast({
        title: "Convite reenviado",
        description: "O convite foi reenviado com sucesso."
      });
      fetchPendingInvitations();
    } else {
      toast({
        title: "Erro ao reenviar convite",
        description: result.error,
        variant: "destructive"
      });
    }
  };

  useEffect(() => {
    fetchUsers();
    fetchPendingInvitations();
  }, []);

  return (
    <div className="p-6 space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-bold">Gerenciamento de Usuários</h1>
          <p className="text-muted-foreground">Gerencie usuários, convites e permissões da plataforma</p>
        </div>
      </div>

      <Tabs defaultValue="invite" className="space-y-6">
        <TabsList>
          <TabsTrigger value="invite" className="flex items-center gap-2">
            <UserPlus className="w-4 h-4" />
            Convidar Usuário
          </TabsTrigger>
          <TabsTrigger value="users" className="flex items-center gap-2">
            <Users className="w-4 h-4" />
            Usuários Ativos
          </TabsTrigger>
          <TabsTrigger value="pending" className="flex items-center gap-2">
            <Mail className="w-4 h-4" />
            Convites Pendentes
          </TabsTrigger>
        </TabsList>

        <TabsContent value="invite">
          <UserInvitationForm />
        </TabsContent>

        <TabsContent value="users">
          <Card>
            <CardHeader>
              <CardTitle>Usuários Ativos</CardTitle>
              <CardDescription>
                Lista de todos os usuários registrados na plataforma
              </CardDescription>
            </CardHeader>
            <CardContent>
              {loading ? (
                <div className="flex items-center justify-center py-8">
                  <div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin"></div>
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Nome</TableHead>
                      <TableHead>Email</TableHead>
                      <TableHead>Role Sistema</TableHead>
                      <TableHead>Projetos</TableHead>
                      <TableHead>Data de Criação</TableHead>
                      <TableHead>Ações</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {users.map((user) => (
                      <TableRow key={user.id}>
                        <TableCell className="font-medium">
                          {user.display_name || 'Nome não informado'}
                        </TableCell>
                        <TableCell>{user.email}</TableCell>
                        <TableCell>
                          {user.user_roles?.map((role, index) => (
                            <Badge key={index} variant="outline" className="mr-1">
                              {role.role}
                            </Badge>
                          ))}
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-wrap gap-1">
                            {user.project_roles?.slice(0, 2).map((projectRole, index) => (
                              <Badge key={index} variant="secondary" className="text-xs">
                                {projectRole.role}
                              </Badge>
                            ))}
                            {user.project_roles?.length > 2 && (
                              <Badge variant="secondary" className="text-xs">
                                +{user.project_roles.length - 2}
                              </Badge>
                            )}
                          </div>
                        </TableCell>
                        <TableCell>
                          {new Date(user.created_at).toLocaleDateString('pt-BR')}
                        </TableCell>
                        <TableCell>
                          <Button variant="outline" size="sm">
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="pending">
          <Card>
            <CardHeader>
              <CardTitle>Convites Pendentes</CardTitle>
              <CardDescription>
                Gerencie convites enviados que ainda não foram aceitos
              </CardDescription>
            </CardHeader>
            <CardContent>
              {invitationsLoading ? (
                <div className="flex items-center justify-center py-8">
                  <div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin"></div>
                </div>
              ) : pendingInvitations.length === 0 ? (
                <div className="text-center py-8 text-muted-foreground">
                  <Mail className="w-12 h-12 mx-auto mb-4 opacity-50" />
                  <p>Nenhum convite pendente</p>
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Nome</TableHead>
                      <TableHead>Email</TableHead>
                      <TableHead>Role Sistema</TableHead>
                      <TableHead>Projetos</TableHead>
                      <TableHead>Expira em</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Ações</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {pendingInvitations.map((invitation) => (
                      <TableRow key={invitation.id}>
                        <TableCell className="font-medium">
                          {invitation.display_name}
                        </TableCell>
                        <TableCell>{invitation.email}</TableCell>
                        <TableCell>
                          <Badge variant="outline">
                            {invitation.system_role}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-wrap gap-1">
                            {Array.isArray(invitation.project_assignments) && 
                             invitation.project_assignments.slice(0, 2).map((assignment: any, index: number) => (
                              <Badge key={index} variant="secondary" className="text-xs">
                                {assignment.role}
                              </Badge>
                            ))}
                            {Array.isArray(invitation.project_assignments) && 
                             invitation.project_assignments.length > 2 && (
                              <Badge variant="secondary" className="text-xs">
                                +{invitation.project_assignments.length - 2}
                              </Badge>
                            )}
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-1">
                            <Calendar className="w-4 h-4" />
                            {new Date(invitation.expires_at).toLocaleDateString('pt-BR')}
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge 
                            variant={invitation.status === 'pending' ? 'default' : 'secondary'}
                          >
                            {invitation.status}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <div className="flex gap-2">
                            <Button 
                              variant="outline" 
                              size="sm"
                              onClick={() => handleResendInvitation(invitation.id)}
                            >
                              Reenviar
                            </Button>
                            <Button 
                              variant="outline" 
                              size="sm"
                              onClick={() => handleCancelInvitation(invitation.id)}
                            >
                              Cancelar
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}