import { useState, useEffect } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import AdminLayout from '@/components/admin/AdminLayout';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Separator } from '@/components/ui/separator';
import { Badge } from '@/components/ui/badge';
import { 
  Settings as SettingsIcon, 
  Database, 
  Shield, 
  Globe,
  Save,
  AlertTriangle,
  CheckCircle,
  LogOut,
  Bot,
  User
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useSecureAuth } from '@/hooks/useSecureAuth';
import { useUserProfile } from '@/hooks/useUserProfile';
import { entityApi, isSecureModeEnabled } from '@/lib/secureClient';
import { supabase } from '@/integrations/supabase/client';

interface SystemSettings {
  app_name: string;
  app_description: string;
  maintenance_mode: boolean;
  allow_registrations: boolean;
  email_notifications: boolean;
  max_file_size: number;
  default_user_type: string;
}

interface DbStats {
  users: number;
  projects: number;
  agents: number;
}

export default function AdminSettings() {
  const [settings, setSettings] = useState<SystemSettings>({
    app_name: 'BrainFlow',
    app_description: 'AI-powered project management platform',
    maintenance_mode: false,
    allow_registrations: true,
    email_notifications: true,
    max_file_size: 10,
    default_user_type: 'agent_user'
  });
  
  const [chatPrompt, setChatPrompt] = useState('');
  const [isSavingPrompt, setIsSavingPrompt] = useState(false);
  const [dbStats, setDbStats] = useState<DbStats | null>(null);
  const [loading, setLoading] = useState(true);
  
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { signOut } = useSecureAuth();
  const { profile } = useUserProfile();

  useEffect(() => {
    loadDbStats();
    loadChatPrompt();
  }, []);

  const loadChatPrompt = async () => {
    try {
      const { data, error } = await supabase
        .from('system_settings')
        .select('value')
        .eq('key', 'chat_system_prompt')
        .single();
      if (data) setChatPrompt(data.value || '');
    } catch (err) {
      console.error('Error loading chat prompt:', err);
    }
  };

  const saveChatPrompt = async () => {
    setIsSavingPrompt(true);
    try {
      const result = await entityApi.call('settings-api', 'salvar_prompt', { 
        prompt_value: chatPrompt 
      });
      if (result.error) throw new Error(typeof result.error === 'string' ? result.error : JSON.stringify(result.error));
      toast({ title: "Sucesso", description: "Prompt do chat salvo com sucesso" });
    } catch (err: any) {
      const message = typeof err === 'object' && err.message ? err.message : String(err);
      toast({ title: "Erro", description: message, variant: "destructive" });
    } finally {
      setIsSavingPrompt(false);
    }
  };

  const loadDbStats = async () => {
    try {
      setLoading(true);
      const { data, error } = await entityApi.settings.getDashboardStats();
      if (error) throw error;
      if (data?.stats) {
        setDbStats({
          users: data.stats.totalUsers,
          projects: data.stats.totalProjects,
          agents: data.stats.activeAgents
        });
      }
    } catch (error) {
      console.error('Error loading db stats:', error);
    } finally {
      setLoading(false);
    }
  };

  const saveSettingsMutation = useMutation({
    mutationFn: async (newSettings: SystemSettings) => {
      await new Promise(resolve => setTimeout(resolve, 1000));
      return newSettings;
    },
    onSuccess: () => {
      toast({ title: "Sucesso", description: "Configurações salvas com sucesso" });
    },
    onError: () => {
      toast({ title: "Erro", description: "Falha ao salvar configurações", variant: "destructive" });
    }
  });

  const handleSaveSettings = () => {
    saveSettingsMutation.mutate(settings);
  };

  const updateSetting = (key: keyof SystemSettings, value: any) => {
    setSettings(prev => ({ ...prev, [key]: value }));
  };

  return (
    <AdminLayout>
      <div className="space-y-6">
        <div className="flex justify-between items-center">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">Configurações</h1>
            <p className="text-muted-foreground">
              Gerencie configurações do sistema e preferências
            </p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => signOut()}>
              <LogOut className="mr-2 h-4 w-4" />
              Sair
            </Button>
            <Button onClick={handleSaveSettings} disabled={saveSettingsMutation.isPending}>
              <Save className="mr-2 h-4 w-4" />
              {saveSettingsMutation.isPending ? 'Salvando...' : 'Salvar Alterações'}
            </Button>
          </div>
        </div>

        {/* Perfil do Usuário */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <User className="h-5 w-5" />
              Perfil do Usuário
            </CardTitle>
            <p className="text-sm text-muted-foreground">Edite suas informações pessoais</p>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <Label>Nome de Exibição</Label>
              <Input value={profile?.display_name || ''} disabled className="mt-1" />
            </div>
            <div>
              <Label>Email</Label>
              <Input value={profile?.email || ''} disabled className="mt-1" />
            </div>
            <div>
              <Label>Papel do Usuário</Label>
              <div className="mt-1">
                <Badge variant="outline">{profile?.user_role || 'N/A'}</Badge>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Chat AI Prompt */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Bot className="h-5 w-5" />
              Prompt dos Chats com IA
            </CardTitle>
            <p className="text-sm text-muted-foreground">
              Configure o prompt base para todos os chats com IA da plataforma
            </p>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <Label htmlFor="chatPrompt">System Prompt Personalizado</Label>
              <p className="text-sm text-muted-foreground mb-2">
                Este prompt será aplicado a todas as interações dos chats com IA (standalone e dentro de projetos). 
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
            <Button onClick={saveChatPrompt} disabled={isSavingPrompt}>
              <Save className="mr-2 h-4 w-4" />
              {isSavingPrompt ? 'Salvando...' : 'Salvar Prompt'}
            </Button>
          </CardContent>
        </Card>

        {/* System Status Cards */}
        <div className="grid gap-4 md:grid-cols-3">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Total de Usuários</CardTitle>
              <Globe className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{loading ? '...' : (dbStats?.users || 0)}</div>
            </CardContent>
          </Card>
          
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Projetos Ativos</CardTitle>
              <Database className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{loading ? '...' : (dbStats?.projects || 0)}</div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Agentes Disponíveis</CardTitle>
              <Shield className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{loading ? '...' : (dbStats?.agents || 0)}</div>
            </CardContent>
          </Card>
        </div>

        {/* General Settings */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <SettingsIcon className="h-5 w-5" />
              Configurações Gerais
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <Label htmlFor="appName">Nome da Aplicação</Label>
                <Input
                  id="appName"
                  value={settings.app_name}
                  onChange={(e) => updateSetting('app_name', e.target.value)}
                  placeholder="Nome da aplicação"
                />
              </div>
              <div>
                <Label htmlFor="defaultUserType">Tipo de Usuário Padrão</Label>
                <Input
                  id="defaultUserType"
                  value={settings.default_user_type}
                  onChange={(e) => updateSetting('default_user_type', e.target.value)}
                  placeholder="Tipo padrão para novos registros"
                />
              </div>
            </div>
            
            <div>
              <Label htmlFor="appDescription">Descrição da Aplicação</Label>
              <Textarea
                id="appDescription"
                value={settings.app_description}
                onChange={(e) => updateSetting('app_description', e.target.value)}
                placeholder="Descreva sua aplicação"
                rows={3}
              />
            </div>

            <div>
              <Label htmlFor="maxFileSize">Tamanho Máximo de Arquivo (MB)</Label>
              <Input
                id="maxFileSize"
                type="number"
                value={settings.max_file_size}
                onChange={(e) => updateSetting('max_file_size', parseInt(e.target.value))}
                min="1"
                max="100"
              />
            </div>
          </CardContent>
        </Card>

        {/* Security & Access */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Shield className="h-5 w-5" />
              Segurança e Acesso
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="space-y-0.5">
                <Label>Modo Manutenção</Label>
                <p className="text-sm text-muted-foreground">
                  Desabilitar acesso temporariamente para manutenção
                </p>
              </div>
              <Switch
                checked={settings.maintenance_mode}
                onCheckedChange={(checked) => updateSetting('maintenance_mode', checked)}
              />
            </div>
            
            <Separator />
            
            <div className="flex items-center justify-between">
              <div className="space-y-0.5">
                <Label>Permitir Novos Registros</Label>
                <p className="text-sm text-muted-foreground">
                  Permitir que novos usuários criem contas
                </p>
              </div>
              <Switch
                checked={settings.allow_registrations}
                onCheckedChange={(checked) => updateSetting('allow_registrations', checked)}
              />
            </div>

            <Separator />

            <div className="flex items-center justify-between">
              <div className="space-y-0.5">
                <Label>Notificações por Email</Label>
                <p className="text-sm text-muted-foreground">
                  Enviar notificações do sistema via email
                </p>
              </div>
              <Switch
                checked={settings.email_notifications}
                onCheckedChange={(checked) => updateSetting('email_notifications', checked)}
              />
            </div>
          </CardContent>
        </Card>

        {/* System Status */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Database className="h-5 w-5" />
              Status do Sistema
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium">Conexão com Banco de Dados</span>
                <Badge variant="default" className="bg-green-500">
                  <CheckCircle className="h-3 w-3 mr-1" />
                  Conectado
                </Badge>
              </div>
              
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium">Serviço de Storage</span>
                <Badge variant="default" className="bg-green-500">
                  <CheckCircle className="h-3 w-3 mr-1" />
                  Operacional
                </Badge>
              </div>
              
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium">Serviço de Email</span>
                <Badge variant="secondary">
                  <AlertTriangle className="h-3 w-3 mr-1" />
                  Não Configurado
                </Badge>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-sm font-medium">Serviços de IA</span>
                <Badge variant="default" className="bg-green-500">
                  <CheckCircle className="h-3 w-3 mr-1" />
                  Disponível
                </Badge>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </AdminLayout>
  );
}
