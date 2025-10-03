import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import { useToast } from '@/hooks/use-toast';
import { invitationService, InvitationData, ProjectAssignment } from '@/lib/services/invitationService';
import { ProjectRole } from '@/hooks/usePermissions';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Plus, X, Upload, User } from 'lucide-react';
import UserTypeSelect from '@/components/admin/UserTypeSelect';
import { UserType } from '@/lib/types/userTypes';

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
    user_type: 'agent_user' as UserType,
    expires_in_days: 7
  });
  const [projectAssignments, setProjectAssignments] = useState<ProjectAssignment[]>([]);
  const [fotoPerfil, setFotoPerfil] = useState<string | null>(null);
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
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

    setIsUploadingImage(true);

    try {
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

  // Fetch available projects
  const { data: projects = [] } = useQuery({
    queryKey: ['admin-projects'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('projects')
        .select('id, nome, cliente')
        .order('nome');
      
      if (error) throw error;
      return data;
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

    const invitationData: InvitationData = {
      email: formData.email,
      display_name: formData.display_name,
      password: formData.password,
      system_role: 'user' as const,
      user_type: formData.user_type as any,
      expires_in_days: formData.expires_in_days,
      project_assignments: projectAssignments.filter(p => p.project_id),
      foto_perfil: fotoPerfil
    };

    const result = await invitationService.createInvitation(invitationData);

    if (result.success) {
      toast({
        title: "Usuário criado!",
        description: `Usuário criado para ${formData.email} com sucesso. Senha temporária: ${result.temporaryPassword}`
      });
      
      // Reset form
      setFormData({
        email: '',
        display_name: '',
        password: '',
        user_type: 'agent_user',
        expires_in_days: 7
      });
      setProjectAssignments([]);
      setFotoPerfil(null);
      
      // Invalidate users query to refresh the list
      queryClient.invalidateQueries({ queryKey: ['admin-users'] });
    } else {
      toast({
        title: "Erro ao criar usuário",
        description: result.error,
        variant: "destructive"
      });
    }

    setIsSubmitting(false);
  };

  return (
    <div className="w-full max-w-md">
      <Card>
        <CardHeader>
          <CardTitle>Criar Novo Usuário</CardTitle>
          <CardDescription>
            Crie uma conta direta para o usuário no sistema
          </CardDescription>
        </CardHeader>
        <CardContent className="max-h-[70vh] overflow-y-auto">
          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Profile Photo */}
            <div className="flex flex-col items-center gap-4 pb-4 border-b">
              <Avatar className="h-20 w-20">
                {fotoPerfil ? (
                  <AvatarImage src={fotoPerfil} alt="Preview" />
                ) : (
                  <AvatarFallback>
                    <User className="h-10 w-10" />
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
                  onChange={handleImageUpload}
                  className="hidden"
                  disabled={isUploadingImage}
                />
                {fotoPerfil && (
                  <Button
                    type="button"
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

            <div>
              <Label htmlFor="email">Email *</Label>
              <Input
                id="email"
                type="email"
                value={formData.email}
                onChange={(e) => setFormData(prev => ({ ...prev, email: e.target.value }))}
                placeholder="usuario@exemplo.com"
                required
              />
            </div>

            <div>
              <Label htmlFor="display_name">Nome de Exibição *</Label>
              <Input
                id="display_name"
                value={formData.display_name}
                onChange={(e) => setFormData(prev => ({ ...prev, display_name: e.target.value }))}
                placeholder="Nome do Usuário"
                required
              />
            </div>

            <div>
              <Label htmlFor="password">Senha *</Label>
              <Input
                id="password"
                type="password"
                value={formData.password}
                onChange={(e) => setFormData(prev => ({ ...prev, password: e.target.value }))}
                placeholder="••••••••"
                required
              />
            </div>

            <UserTypeSelect 
              value={formData.user_type}
              onValueChange={(value) => setFormData(prev => ({ ...prev, user_type: value }))}
            />

            <div>
              <div className="flex justify-between items-center mb-2">
                <Label>Projetos</Label>
                <Button type="button" onClick={handleAddProjectAssignment} size="sm" variant="outline">
                  <Plus className="w-4 h-4" />
                </Button>
              </div>

              {projectAssignments.map((assignment, index) => (
                <div key={index} className="space-y-2 p-3 border rounded-lg">
                  <div className="flex justify-between items-start">
                    <span className="text-sm font-medium">Projeto #{index + 1}</span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => handleRemoveProjectAssignment(index)}
                    >
                      <X className="w-4 h-4" />
                    </Button>
                  </div>
                  
                  <div className="space-y-2">
                    <Select
                      value={assignment.project_id}
                      onValueChange={(value) => handleProjectAssignmentChange(index, 'project_id', value)}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Selecione um projeto" />
                      </SelectTrigger>
                      <SelectContent>
                        {projects.map((project) => (
                          <SelectItem key={project.id} value={project.id}>
                            {project.nome} {project.cliente && `(${project.cliente})`}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>

                    <Select
                      value={assignment.role}
                      onValueChange={(value: ProjectRole) => handleProjectAssignmentChange(index, 'role', value)}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Selecione role" />
                      </SelectTrigger>
                      <SelectContent>
                        {Object.entries(ROLE_DESCRIPTIONS).map(([role, description]) => (
                          <SelectItem key={role} value={role}>
                            <div>
                              <div className="font-medium capitalize">{role}</div>
                              <div className="text-sm text-muted-foreground">{description}</div>
                            </div>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              ))}

              {projectAssignments.length === 0 && (
                <div className="text-center text-muted-foreground text-sm py-4 border border-dashed rounded-lg">
                  Nenhum projeto selecionado
                </div>
              )}
            </div>

            <div className="flex justify-end gap-3 pt-4">
              <Button 
                type="button" 
                variant="outline"
                onClick={() => {
                  setFormData({
                    email: '',
                    display_name: '',
                    password: '',
                    user_type: 'agent_user',
                    expires_in_days: 7
                  });
                  setProjectAssignments([]);
                  setFotoPerfil(null);
                }}
              >
                Limpar
              </Button>
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting ? 'Criando...' : 'Criar Usuário'}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}