import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Separator } from '@/components/ui/separator';
import { useToast } from '@/hooks/use-toast';
import { invitationService, InvitationData, ProjectAssignment } from '@/lib/services/invitationService';
import { ProjectRole } from '@/hooks/usePermissions';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Plus, X } from 'lucide-react';

const ROLE_DESCRIPTIONS = {
  owner: 'Controle total do projeto',
  manager: 'Gerencia equipe e configurações',
  member: 'Edita e colabora no projeto',
  viewer: 'Apenas visualização',
  guest: 'Acesso limitado e temporário'
};

const ROLE_TEMPLATES = {
  'project-manager': {
    name: 'Gerente de Projeto',
    system_role: 'user' as const,
    default_project_role: 'manager' as ProjectRole
  },
  'technical-collaborator': {
    name: 'Colaborador Técnico',
    system_role: 'user' as const,
    default_project_role: 'member' as ProjectRole
  },
  'stakeholder': {
    name: 'Stakeholder',
    system_role: 'user' as const,
    default_project_role: 'viewer' as ProjectRole
  },
  'temporary-consultant': {
    name: 'Consultor Temporário',
    system_role: 'user' as const,
    default_project_role: 'guest' as ProjectRole
  }
};

export default function UserInvitationForm() {
  const [formData, setFormData] = useState({
    email: '',
    display_name: '',
    system_role: 'user' as 'admin' | 'user',
    expires_in_days: 7
  });
  const [projectAssignments, setProjectAssignments] = useState<ProjectAssignment[]>([]);
  const [selectedTemplate, setSelectedTemplate] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { toast } = useToast();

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

  const applyTemplate = (templateKey: string) => {
    const template = ROLE_TEMPLATES[templateKey as keyof typeof ROLE_TEMPLATES];
    if (!template) return;

    setFormData(prev => ({
      ...prev,
      system_role: template.system_role
    }));

    // Apply template to existing project assignments
    setProjectAssignments(prev => prev.map(assignment => ({
      ...assignment,
      role: template.default_project_role
    })));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.email || !formData.display_name) {
      toast({
        title: "Erro",
        description: "Por favor, preencha todos os campos obrigatórios.",
        variant: "destructive"
      });
      return;
    }

    setIsSubmitting(true);

    const invitationData: InvitationData = {
      ...formData,
      project_assignments: projectAssignments.filter(p => p.project_id)
    };

    const result = await invitationService.createInvitation(invitationData);

    if (result.success) {
      toast({
        title: "Convite enviado!",
        description: `Convite enviado para ${formData.email} com sucesso.`
      });
      
      // Reset form
      setFormData({
        email: '',
        display_name: '',
        system_role: 'user',
        expires_in_days: 7
      });
      setProjectAssignments([]);
      setSelectedTemplate('');
    } else {
      toast({
        title: "Erro ao enviar convite",
        description: result.error,
        variant: "destructive"
      });
    }

    setIsSubmitting(false);
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Convidar Novo Usuário</CardTitle>
        <CardDescription>
          Configure as permissões e projetos para o novo usuário
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-6">
          <Tabs defaultValue="basic" className="w-full">
            <TabsList>
              <TabsTrigger value="basic">Informações Básicas</TabsTrigger>
              <TabsTrigger value="projects">Projetos</TabsTrigger>
              <TabsTrigger value="templates">Templates</TabsTrigger>
            </TabsList>

            <TabsContent value="basic" className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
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
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="system_role">Role do Sistema</Label>
                  <Select 
                    value={formData.system_role} 
                    onValueChange={(value: 'admin' | 'user') => 
                      setFormData(prev => ({ ...prev, system_role: value }))
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="user">Usuário</SelectItem>
                      <SelectItem value="admin">Administrador</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label htmlFor="expires_in_days">Expira em (dias)</Label>
                  <Input
                    id="expires_in_days"
                    type="number"
                    min="1"
                    max="365"
                    value={formData.expires_in_days}
                    onChange={(e) => setFormData(prev => ({ ...prev, expires_in_days: parseInt(e.target.value) }))}
                  />
                </div>
              </div>
            </TabsContent>

            <TabsContent value="projects" className="space-y-4">
              <div className="flex justify-between items-center">
                <h3 className="text-lg font-medium">Atribuições de Projeto</h3>
                <Button type="button" onClick={handleAddProjectAssignment} size="sm">
                  <Plus className="w-4 h-4 mr-2" />
                  Adicionar Projeto
                </Button>
              </div>

              {projectAssignments.map((assignment, index) => (
                <Card key={index}>
                  <CardContent className="pt-4">
                    <div className="flex justify-between items-start mb-4">
                      <h4 className="font-medium">Projeto #{index + 1}</h4>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => handleRemoveProjectAssignment(index)}
                      >
                        <X className="w-4 h-4" />
                      </Button>
                    </div>
                    
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <Label htmlFor={`project-${index}`}>Projeto</Label>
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
                      </div>
                      <div>
                        <Label htmlFor={`role-${index}`}>Role</Label>
                        <Select
                          value={assignment.role}
                          onValueChange={(value: ProjectRole) => handleProjectAssignmentChange(index, 'role', value)}
                        >
                          <SelectTrigger>
                            <SelectValue />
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
                  </CardContent>
                </Card>
              ))}

              {projectAssignments.length === 0 && (
                <Card className="border-dashed">
                  <CardContent className="pt-6 text-center text-muted-foreground">
                    <p>Nenhum projeto atribuído</p>
                    <p className="text-sm">Clique em "Adicionar Projeto" para começar</p>
                  </CardContent>
                </Card>
              )}
            </TabsContent>

            <TabsContent value="templates" className="space-y-4">
              <div>
                <h3 className="text-lg font-medium mb-4">Templates de Role</h3>
                <div className="grid grid-cols-2 gap-4">
                  {Object.entries(ROLE_TEMPLATES).map(([key, template]) => (
                    <Card 
                      key={key} 
                      className={`cursor-pointer transition-colors ${
                        selectedTemplate === key ? 'border-primary bg-primary/5' : 'hover:border-primary/50'
                      }`}
                      onClick={() => {
                        setSelectedTemplate(key);
                        applyTemplate(key);
                      }}
                    >
                      <CardContent className="pt-4">
                        <div className="flex items-center justify-between mb-2">
                          <h4 className="font-medium">{template.name}</h4>
                          <Badge variant="outline" className="text-xs">
                            {template.default_project_role}
                          </Badge>
                        </div>
                        <p className="text-sm text-muted-foreground">
                          Role: {template.system_role} | Projeto: {template.default_project_role}
                        </p>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </div>
            </TabsContent>
          </Tabs>

          <Separator />

          <div className="flex justify-end gap-3">
            <Button 
              type="button" 
              variant="outline"
              onClick={() => {
                setFormData({
                  email: '',
                  display_name: '',
                  system_role: 'user',
                  expires_in_days: 7
                });
                setProjectAssignments([]);
                setSelectedTemplate('');
              }}
            >
              Limpar
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? 'Enviando...' : 'Enviar Convite'}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}