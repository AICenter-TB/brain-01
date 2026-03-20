import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import { useToast } from '@/hooks/use-toast';
import { invitationService, InvitationData, ProjectAssignment } from '@/lib/services/invitationService';
import { ProjectRole } from '@/hooks/usePermissions';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Plus, X, Upload, User } from 'lucide-react';
import UserRoleSelect from '@/components/admin/UserRoleSelect';
import { UserRole } from '@/lib/types/permissions';
import { entityApi } from '@/lib/secureClient';

const ROLE_DESCRIPTIONS = {
  owner: 'Controle total do projeto',
  manager: 'Gerencia equipe e configurações',
  member: 'Edita e colabora no projeto',
  viewer: 'Apenas visualização',
  guest: 'Acesso limitado e temporário'
};

export default function UserInvitationForm() {
  const [formData, setFormData] = useState({
    email: '',
    display_name: '',
    password: '',
    user_role: 'especialista' as UserRole,
    expires_in_days: 7
  });
  const [projectAssignments, setProjectAssignments] = useState<ProjectAssignment[]>([]);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { toast } = useToast();
  const queryClient = useQueryClient();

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

  // Fetch available projects
  const { data: projects = [] } = useQuery({
    queryKey: ['admin-projects'],
    queryFn: async () => {
      const { data, error } = await entityApi.call<{ data: any[] } | any[]>('projects-api', 'listar_admin', {
        limit: 500,
      });

      if (error) throw error;
      const rows = Array.isArray(data) ? data : (data as any)?.data;
      return (rows || []) as Array<{ id: string; nome: string; cliente: string | null }>;
    }
  });

  const handleAddProjectAssignment = () => {
    setProjectAssignments([...projectAssignments, {
      project_id: '',
      role: 'member',
      custom_permissions: []
    }]);
  };

  const handleRemoveProjectAssignment = (index: number) => {
    setProjectAssignments(projectAssignments.filter((_, i) => i !== index));
  };

  const handleProjectAssignmentChange = (index: number, field: keyof ProjectAssignment, value: any) => {
    const updated = [...projectAssignments];
    updated[index] = { ...updated[index], [field]: value };
    setProjectAssignments(updated);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.email || !formData.display_name || !formData.password) {
      toast({
        title: "Erro",
        description: "Por favor, preencha todos os campos obrigatórios.",
        variant: "destructive"
      });
      return;
    }

    setIsSubmitting(true);

    try {
      // Step 1: Create user without photo first
      const invitationData: InvitationData = {
        email: formData.email,
        display_name: formData.display_name,
        password: formData.password,
        system_role: 'user' as const,
        user_role: formData.user_role,
        expires_in_days: formData.expires_in_days,
        project_assignments: projectAssignments.filter(p => p.project_id),
        foto_perfil: null
      };

      const result = await invitationService.createInvitation(invitationData);

      if (!result.success) {
        throw new Error(result.error || 'Erro ao criar usuário');
      }

      // Step 2: If photo selected, upload it and update profile
      if (selectedFile && result.user?.id) {
        setIsUploadingImage(true);
        const userId = result.user.id;
        const fileExt = selectedFile.name.split('.').pop();
        const fileName = `${userId}.${fileExt}`;
        const filePath = `${userId}/${fileName}`;

        const { error: uploadError } = await supabase.storage
          .from('profile-pictures')
          .upload(filePath, selectedFile, {
            upsert: true
          });

        if (uploadError) {
          console.error('Upload error:', uploadError);
          throw uploadError;
        }

        const { data: urlData } = supabase.storage
          .from('profile-pictures')
          .getPublicUrl(filePath);

        // Update profile with photo URL
        const { error: updateError } = await supabase
          .from('profiles')
          .update({ foto_perfil: urlData.publicUrl })
          .eq('id', userId);

        if (updateError) {
          console.error('Update error:', updateError);
          throw updateError;
        }

        setIsUploadingImage(false);
      }

      toast({
        title: "Usuário criado!",
        description: `Usuário criado para ${formData.email} com sucesso.`
      });
      
      // Reset form
      setFormData({
        email: '',
        display_name: '',
        password: '',
        user_role: 'especialista',
        expires_in_days: 7
      });
      setProjectAssignments([]);
      setSelectedFile(null);
      setPreviewUrl(null);
      
      // Invalidate users query to refresh the list
      queryClient.invalidateQueries({ queryKey: ['admin-users'] });

      // Close the dialog by dispatching a custom event
      window.dispatchEvent(new CustomEvent('close-invite-dialog'));
    } catch (error: any) {
      toast({
        title: "Erro ao criar usuário",
        description: error.message || "Ocorreu um erro desconhecido",
        variant: "destructive"
      });
    } finally {
      setIsSubmitting(false);
      setIsUploadingImage(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6 py-4">
      {/* Profile Photo */}
      <div className="flex flex-col items-center gap-4 pb-4 border-b border-border">
        <Avatar className="h-24 w-24">
          {previewUrl ? (
            <AvatarImage src={previewUrl} alt="Preview" />
          ) : (
            <AvatarFallback className="bg-muted">
              <User className="h-12 w-12 text-muted-foreground" />
            </AvatarFallback>
          )}
        </Avatar>
        <div className="flex flex-col items-center gap-2">
          <Label htmlFor="new-user-photo" className="cursor-pointer">
            <div className="flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-md hover:bg-primary/90 transition-colors text-sm">
              <Upload className="h-4 w-4" />
              {isUploadingImage ? 'Carregando...' : 'Enviar Foto'}
            </div>
          </Label>
          <Input
            id="new-user-photo"
            type="file"
            accept="image/*"
            onChange={handleImageSelect}
            className="hidden"
            disabled={isUploadingImage || isSubmitting}
          />
          {previewUrl && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setSelectedFile(null);
                setPreviewUrl(null);
              }}
            >
              Remover Foto
            </Button>
          )}
          <p className="text-xs text-muted-foreground text-center">
            Máximo 5MB - JPG, PNG, GIF, WebP
          </p>
        </div>
      </div>

      {/* Basic Info */}
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <Label htmlFor="email">Email *</Label>
          <Input
            id="email"
            type="email"
            value={formData.email}
            onChange={(e) => setFormData(prev => ({ ...prev, email: e.target.value }))}
            placeholder="usuario@exemplo.com"
            required
            disabled={isSubmitting}
          />
        </div>

        <div className="sm:col-span-2">
          <Label htmlFor="display_name">Nome de Exibição *</Label>
          <Input
            id="display_name"
            value={formData.display_name}
            onChange={(e) => setFormData(prev => ({ ...prev, display_name: e.target.value }))}
            placeholder="Nome do Usuário"
            required
            disabled={isSubmitting}
          />
        </div>

        <div className="sm:col-span-2">
          <Label htmlFor="password">Senha *</Label>
          <Input
            id="password"
            type="password"
            value={formData.password}
            onChange={(e) => setFormData(prev => ({ ...prev, password: e.target.value }))}
            placeholder="••••••••"
            required
            disabled={isSubmitting}
          />
        </div>

        <div className="sm:col-span-2">
          <UserRoleSelect 
            value={formData.user_role}
            onValueChange={(value) => setFormData(prev => ({ ...prev, user_role: value }))}
            disabled={isSubmitting}
          />
        </div>
      </div>

      {/* Project Assignments */}
      <div className="space-y-3">
        <div className="flex justify-between items-center">
          <Label>Atribuições de Projetos</Label>
          <Button 
            type="button" 
            onClick={handleAddProjectAssignment} 
            size="sm" 
            variant="outline"
            disabled={isSubmitting}
          >
            <Plus className="w-4 h-4 mr-1" />
            Adicionar
          </Button>
        </div>

        <div className="space-y-3">
          {projectAssignments.map((assignment, index) => (
            <div key={index} className="space-y-3 p-4 border border-border rounded-lg bg-card">
              <div className="flex justify-between items-start">
                <span className="text-sm font-medium text-card-foreground">Projeto #{index + 1}</span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => handleRemoveProjectAssignment(index)}
                  disabled={isSubmitting}
                >
                  <X className="w-4 h-4" />
                </Button>
              </div>
              
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <Label className="text-xs">Projeto</Label>
                  <Select
                    value={assignment.project_id}
                    onValueChange={(value) => handleProjectAssignmentChange(index, 'project_id', value)}
                    disabled={isSubmitting}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Selecione um projeto" />
                    </SelectTrigger>
                    <SelectContent className="bg-popover">
                      {projects.map((project) => (
                        <SelectItem key={project.id} value={project.id}>
                          {project.nome} {project.cliente && `(${project.cliente})`}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="sm:col-span-2">
                  <Label className="text-xs">Role</Label>
                  <Select
                    value={assignment.role}
                    onValueChange={(value: ProjectRole) => handleProjectAssignmentChange(index, 'role', value)}
                    disabled={isSubmitting}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Selecione role" />
                    </SelectTrigger>
                    <SelectContent className="bg-popover">
                      {Object.entries(ROLE_DESCRIPTIONS).map(([role, description]) => (
                        <SelectItem key={role} value={role}>
                          <div>
                            <div className="font-medium capitalize">{role}</div>
                            <div className="text-xs text-muted-foreground">{description}</div>
                          </div>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </div>
          ))}
        </div>

        {projectAssignments.length === 0 && (
          <div className="text-center text-muted-foreground text-sm py-6 border border-dashed border-border rounded-lg bg-muted/10">
            Nenhum projeto atribuído. Clique em "Adicionar" para atribuir projetos.
          </div>
        )}
      </div>

      {/* Action Buttons */}
      <div className="flex justify-end gap-3 pt-4 border-t border-border">
        <Button 
          type="button" 
          variant="outline"
          onClick={() => {
            setFormData({
              email: '',
              display_name: '',
              password: '',
              user_role: 'especialista',
              expires_in_days: 7
            });
            setProjectAssignments([]);
            setSelectedFile(null);
            setPreviewUrl(null);
          }}
          disabled={isSubmitting}
        >
          Limpar
        </Button>
        <Button type="submit" disabled={isSubmitting || isUploadingImage}>
          {isSubmitting ? 'Criando...' : 'Criar Usuário'}
        </Button>
      </div>
    </form>
  );
}
