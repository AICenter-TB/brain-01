import { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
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
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import { Upload, User as UserIcon } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import UserRoleSelect from '@/components/admin/UserRoleSelect';
import { UserRole } from '@/lib/types/permissions';
import { entityApi } from '@/lib/secureClient';

interface User {
  id: string;
  email: string;
  display_name: string | null;
  user_role: UserRole;
  created_at: string;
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
  const [userRole, setUserRole] = useState<UserRole>(user.user_role || 'especialista');
  const [selectedProjectId, setSelectedProjectId] = useState<string>('');
  const [selectedRole, setSelectedRole] = useState<string>('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(user.foto_perfil || null);
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const [showResetPasswordDialog, setShowResetPasswordDialog] = useState(false);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  // Sync state when dialog opens or user changes
  useEffect(() => {
    if (open && user) {
      setDisplayName(user.display_name || '');
      setUserRole(user.user_role || 'especialista');
      setPreviewUrl(user.foto_perfil || null);
      setSelectedFile(null);
      
      // Force refetch to ensure we have latest data
      queryClient.invalidateQueries({ queryKey: ['admin-users'] });
    }
  }, [open, user, queryClient]);

  const handleImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      toast({
        title: "Erro",
        description: "Por favor, selecione apenas arquivos de imagem.",
        variant: "destructive"
      });
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      toast({
        title: "Erro",
        description: "A imagem deve ter no máximo 5MB.",
        variant: "destructive"
      });
      return;
    }

    setSelectedFile(file);
    const reader = new FileReader();
    reader.onloadend = () => {
      setPreviewUrl(reader.result as string);
    };
    reader.readAsDataURL(file);
  };

  const { data: projects } = useQuery({
    queryKey: ['projects-for-assignment'],
    queryFn: async () => {
      const { data, error } = await entityApi.call<{ data: any[] } | any[]>('projects-api', 'listar_admin', {
        limit: 500,
      });
      if (error) throw error;
      const rows = Array.isArray(data) ? data : (data as any)?.data;
      return (rows || []) as Array<{ id: string; nome: string }>;
    }
  });

  const updateUserMutation = useMutation({
    mutationFn: async ({ userId, displayName, userRole, photoFile }: { 
      userId: string; 
      displayName: string; 
      userRole: UserRole;
      photoFile: File | null;
    }) => {
      let photoUrl: string | null = previewUrl;

      // Upload new photo if selected
      if (photoFile) {
        setIsUploadingImage(true);
        
        // Delete old photo if exists
        if (user.foto_perfil && user.foto_perfil.includes('profile-pictures')) {
          const oldPath = user.foto_perfil.split('/profile-pictures/')[1];
          if (oldPath) {
            await supabase.storage
              .from('profile-pictures')
              .remove([oldPath]);
          }
        }

        const fileExt = photoFile.name.split('.').pop();
        const fileName = `${userId}.${fileExt}`;
        const filePath = `${userId}/${fileName}`;

        const { error: uploadError } = await supabase.storage
          .from('profile-pictures')
          .upload(filePath, photoFile, {
            upsert: true
          });

        if (uploadError) throw uploadError;

        const { data: urlData } = supabase.storage
          .from('profile-pictures')
          .getPublicUrl(filePath);

        photoUrl = urlData.publicUrl;
        setIsUploadingImage(false);
      }

      // Update profile with new user_role
      const { error } = await supabase
        .from('profiles')
        .update({ 
          display_name: displayName,
          user_role: userRole as any,
          foto_perfil: photoUrl
        })
        .eq('id', userId);

      if (error) throw error;
    },
    onSuccess: () => {
      toast({
        title: "Usuário atualizado com sucesso",
        description: "O usuário precisará fazer logout e login novamente para as permissões entrarem em vigor."
      });
      setSelectedFile(null);
      onSuccess();
      queryClient.invalidateQueries({ queryKey: ['admin-users'] });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to update user",
        variant: "destructive"
      });
      setIsUploadingImage(false);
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

  const handleSaveUser = () => {
    updateUserMutation.mutate({ 
      userId: user.id, 
      displayName,
      userRole,
      photoFile: selectedFile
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

  const handleRemovePhoto = async () => {
    if (user.foto_perfil && user.foto_perfil.includes('profile-pictures')) {
      const path = user.foto_perfil.split('/profile-pictures/')[1];
      if (path) {
        await supabase.storage
          .from('profile-pictures')
          .remove([path]);
      }
    }
    setPreviewUrl(null);
    setSelectedFile(null);
  };

  const resetPasswordMutation = useMutation({
    mutationFn: async (email: string) => {
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/auth`
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast({
        title: "Email enviado",
        description: "Um link de redefinição de senha foi enviado para o email do usuário."
      });
    },
    onError: (error: any) => {
      toast({
        title: "Erro",
        description: error.message || "Falha ao enviar email de redefinição",
        variant: "destructive"
      });
    }
  });

  const handleResetPassword = () => {
    setShowResetPasswordDialog(true);
  };

  const confirmResetPassword = () => {
    resetPasswordMutation.mutate(user.email);
    setShowResetPasswordDialog(false);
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
          <div className="flex flex-col items-center gap-4 pb-4 border-b border-border">
            <Avatar className="h-24 w-24 border-2 border-border">
              {previewUrl ? (
                <AvatarImage 
                  src={previewUrl} 
                  alt={displayName || 'User'}
                />
              ) : null}
              <AvatarFallback className="bg-muted">
                <UserIcon className="h-12 w-12 text-muted-foreground" />
              </AvatarFallback>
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
                onChange={handleImageSelect}
                className="hidden"
                disabled={isUploadingImage || updateUserMutation.isPending}
              />
              {previewUrl && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleRemovePhoto}
                  disabled={isUploadingImage || updateUserMutation.isPending}
                >
                  Remover Foto
                </Button>
              )}
              <p className="text-xs text-muted-foreground">
                Máximo 5MB - JPG, PNG, GIF, WebP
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
                disabled={updateUserMutation.isPending}
              />
            </div>
            <div className="sm:col-span-2">
              <Label>Email</Label>
              <Input value={user.email} disabled />
            </div>
            <div className="sm:col-span-2">
              <UserRoleSelect 
                value={userRole}
                onValueChange={setUserRole}
                disabled={updateUserMutation.isPending}
              />
            </div>
            <div className="sm:col-span-2 flex flex-col sm:flex-row gap-2">
              <Button 
                onClick={handleSaveUser} 
                disabled={updateUserMutation.isPending || isUploadingImage} 
                className="flex-1"
              >
                {updateUserMutation.isPending || isUploadingImage ? 'Salvando...' : 'Salvar Alterações'}
              </Button>
              <Button 
                onClick={handleResetPassword}
                disabled={resetPasswordMutation.isPending}
                variant="outline"
                className="flex-1"
              >
                {resetPasswordMutation.isPending ? 'Enviando...' : 'Resetar Senha'}
              </Button>
            </div>
          </div>

          {/* Project Permissions */}
          <Card className="border-border bg-card">
            <CardHeader>
              <CardTitle className="text-card-foreground">Permissões de Projeto</CardTitle>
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
                    <SelectContent className="bg-popover">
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
                    <SelectContent className="bg-popover">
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

      <AlertDialog open={showResetPasswordDialog} onOpenChange={setShowResetPasswordDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirmar Reset de Senha</AlertDialogTitle>
            <AlertDialogDescription>
              Enviar email de redefinição de senha para {user.email}?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={confirmResetPassword}>Enviar</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Dialog>
  );
}