import { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import { X, Upload, User as UserIcon } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import UserTypeSelect from '@/components/admin/UserTypeSelect';
import { UserType } from '@/lib/types/userTypes';

interface User {
  id: string;
  email: string;
  display_name: string | null;
  user_type: UserType;
  created_at: string;
  roles: Array<{ role: string }>;
  foto_perfil?: string | null;
}

interface UserEditDialogProps {
  user: User;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess: () => void;
}

export default function UserEditDialog({ user, open, onOpenChange, onSuccess }: UserEditDialogProps) {
  const [displayName, setDisplayName] = useState(user.display_name || '');
  const [userType, setUserType] = useState<UserType>(user.user_type || 'agent_user');
  const [selectedProjectId, setSelectedProjectId] = useState<string>('');
  const [selectedRole, setSelectedRole] = useState<string>('');
  const [fotoPerfil, setFotoPerfil] = useState<string | null>(user.foto_perfil || null);
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  // Sync state with user prop when it changes
  useEffect(() => {
    setDisplayName(user.display_name || '');
    setUserType(user.user_type || 'agent_user');
    setFotoPerfil(user.foto_perfil || null);
  }, [user]);

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Validate file type
    if (!file.type.startsWith('image/')) {
      toast({
        title: "Erro",
        description: "Por favor, selecione apenas arquivos de imagem.",
        variant: "destructive"
      });
      return;
    }

    // Validate file size (max 5MB)
    if (file.size > 5 * 1024 * 1024) {
      toast({
        title: "Erro",
        description: "A imagem deve ter no máximo 5MB.",
        variant: "destructive"
      });
      return;
    }

    setIsUploadingImage(true);

    try {
      // Convert image to base64
      const reader = new FileReader();
      reader.onloadend = () => {
        const base64String = reader.result as string;
        setFotoPerfil(base64String);
        setIsUploadingImage(false);
      };
      reader.onerror = () => {
        toast({
          title: "Erro",
          description: "Falha ao carregar a imagem.",
          variant: "destructive"
        });
        setIsUploadingImage(false);
      };
      reader.readAsDataURL(file);
    } catch (error) {
      toast({
        title: "Erro",
        description: "Falha ao processar a imagem.",
        variant: "destructive"
      });
      setIsUploadingImage(false);
    }
  };

  const { data: projects } = useQuery({
    queryKey: ['projects-for-assignment'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('projects')
        .select('id, nome')
        .order('nome');

      if (error) throw error;
      return data;
    }
  });

  const updateUserMutation = useMutation({
    mutationFn: async ({ userId, displayName, userType, fotoPerfil }: { 
      userId: string; 
      displayName: string; 
      userType: UserType;
      fotoPerfil: string | null;
    }) => {
      const { error } = await supabase
        .from('profiles')
        .update({ 
          display_name: displayName,
          user_type: userType as any,
          foto_perfil: fotoPerfil
        })
        .eq('id', userId);

      if (error) throw error;
    },
    onSuccess: () => {
      toast({
        title: "Success",
        description: "User updated successfully"
      });
      onSuccess();
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to update user",
        variant: "destructive"
      });
    }
  });

  const assignProjectRoleMutation = useMutation({
    mutationFn: async ({ userId, projectId, role }: { userId: string; projectId: string; role: string }) => {
      const { error } = await supabase
        .from('project_roles')
        .insert({ 
          user_id: userId, 
          project_id: projectId, 
          role: role as any 
        });

      if (error) throw error;
    },
    onSuccess: () => {
      toast({
        title: "Success",
        description: "Project role assigned successfully"
      });
      setSelectedProjectId('');
      setSelectedRole('');
      queryClient.invalidateQueries({ queryKey: ['admin-users'] });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to assign project role",
        variant: "destructive"
      });
    }
  });

  const removeProjectRoleMutation = useMutation({
    mutationFn: async ({ userId, projectId }: { userId: string; projectId: string }) => {
      const { error } = await supabase
        .from('project_roles')
        .delete()
        .eq('user_id', userId)
        .eq('project_id', projectId);

      if (error) throw error;
    },
    onSuccess: () => {
      toast({
        title: "Success",
        description: "Project role removed successfully"
      });
      queryClient.invalidateQueries({ queryKey: ['admin-users'] });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to remove project role",
        variant: "destructive"
      });
    }
  });

  const handleSaveUser = () => {
    updateUserMutation.mutate({ 
      userId: user.id, 
      displayName,
      userType,
      fotoPerfil
    });
  };

  const handleAssignRole = () => {
    if (selectedProjectId && selectedRole) {
      assignProjectRoleMutation.mutate({
        userId: user.id,
        projectId: selectedProjectId,
        role: selectedRole
      });
    }
  };

  const handleRemoveRole = (projectId: string) => {
    removeProjectRoleMutation.mutate({ userId: user.id, projectId });
  };

  const projectRoles = ['owner', 'manager', 'member', 'viewer', 'guest'];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Editar Usuário: {user.email}</DialogTitle>
        </DialogHeader>

        <div className="space-y-6">
          {/* Profile Photo */}
          <div className="flex flex-col items-center gap-4 pb-4 border-b">
            <Avatar className="h-24 w-24">
              {fotoPerfil ? (
                <AvatarImage src={fotoPerfil} alt={displayName || 'User'} />
              ) : (
                <AvatarFallback>
                  <UserIcon className="h-12 w-12" />
                </AvatarFallback>
              )}
            </Avatar>
            <div className="flex flex-col items-center gap-2">
              <Label htmlFor="photo-upload" className="cursor-pointer">
                <div className="flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-md hover:bg-primary/90 transition-colors">
                  <Upload className="h-4 w-4" />
                  {isUploadingImage ? 'Carregando...' : 'Enviar Foto'}
                </div>
              </Label>
              <Input
                id="photo-upload"
                type="file"
                accept="image/*"
                onChange={handleImageUpload}
                className="hidden"
                disabled={isUploadingImage}
              />
              {fotoPerfil && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setFotoPerfil(null)}
                >
                  Remover Foto
                </Button>
              )}
              <p className="text-xs text-muted-foreground">
                Máximo 5MB - JPG, PNG, GIF
              </p>
            </div>
          </div>

          {/* Basic Info */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Label htmlFor="displayName">Nome de Exibição</Label>
              <Input
                id="displayName"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Digite o nome"
              />
            </div>
            <div className="sm:col-span-2">
              <Label>Email</Label>
              <Input value={user.email} disabled />
            </div>
            <div className="sm:col-span-1">
              <UserTypeSelect 
                value={userType}
                onValueChange={setUserType}
              />
            </div>
            <div className="sm:col-span-1">
              <Label>Role do Sistema</Label>
              <div className="flex gap-2 flex-wrap">
                {user.roles?.map((role, index) => (
                  <Badge key={index} variant="secondary">
                    {role.role}
                  </Badge>
                ))}
              </div>
            </div>
            <div className="sm:col-span-2">
              <Button onClick={handleSaveUser} disabled={updateUserMutation.isPending} className="w-full">
                {updateUserMutation.isPending ? 'Salvando...' : 'Salvar Alterações'}
              </Button>
            </div>
          </div>

          {/* Project Permissions */}
          <Card>
            <CardHeader>
              <CardTitle>Permissões de Projeto</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* Current Project Roles */}
              <div>
                <Label>Roles de Projeto Atuais</Label>
                <div className="space-y-2 mt-2">
                  <p className="text-muted-foreground text-sm">Gerenciamento de roles de projeto estará disponível em breve</p>
                </div>
              </div>

              {/* Assign New Role */}
              <div className="space-y-2">
                <Label>Atribuir Nova Role de Projeto</Label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <Select value={selectedProjectId} onValueChange={setSelectedProjectId}>
                    <SelectTrigger className="flex-1">
                      <SelectValue placeholder="Selecionar projeto" />
                    </SelectTrigger>
                    <SelectContent>
                      {projects?.map((project) => (
                        <SelectItem key={project.id} value={project.id}>
                          {project.nome}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Select value={selectedRole} onValueChange={setSelectedRole}>
                    <SelectTrigger className="flex-1">
                      <SelectValue placeholder="Selecionar role" />
                    </SelectTrigger>
                    <SelectContent>
                      {projectRoles.map((role) => (
                        <SelectItem key={role} value={role}>
                          {role}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Button 
                    onClick={handleAssignRole}
                    disabled={!selectedProjectId || !selectedRole || assignProjectRoleMutation.isPending}
                    className="sm:w-auto w-full"
                  >
                    {assignProjectRoleMutation.isPending ? 'Atribuindo...' : 'Atribuir'}
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </DialogContent>
    </Dialog>
  );
}