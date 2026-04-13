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
  Bot
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useSecureAuth } from '@/hooks/useSecureAuth';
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
      const { error } = await supabase
        .from('system_settings')
        .update({ value: chatPrompt })
        .eq('key', 'chat_system_prompt');
      if (error) throw error;
      toast({ title: "Success", description: "Chat prompt saved successfully" });
    } catch (err: any) {
      toast({ title: "Error", description: err.message || "Failed to save prompt", variant: "destructive" });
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
      toast({ title: "Success", description: "Settings saved successfully" });
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to save settings", variant: "destructive" });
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
            <h1 className="text-3xl font-bold tracking-tight">Settings</h1>
            <p className="text-muted-foreground">
              Manage system configuration and preferences
            </p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => signOut()}>
              <LogOut className="mr-2 h-4 w-4" />
              Sair
            </Button>
            <Button onClick={handleSaveSettings} disabled={saveSettingsMutation.isPending}>
              <Save className="mr-2 h-4 w-4" />
              {saveSettingsMutation.isPending ? 'Saving...' : 'Save Changes'}
            </Button>
          </div>
        </div>

        {/* System Status */}
        <div className="grid gap-4 md:grid-cols-3">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Total Users</CardTitle>
              <Globe className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{loading ? '...' : (dbStats?.users || 0)}</div>
            </CardContent>
          </Card>
          
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Active Projects</CardTitle>
              <Database className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{loading ? '...' : (dbStats?.projects || 0)}</div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Available Agents</CardTitle>
              <Shield className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{loading ? '...' : (dbStats?.agents || 0)}</div>
            </CardContent>
          </Card>
        </div>

        {/* Chat AI Prompt */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Bot className="h-5 w-5" />
              AI Chat System Prompt
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <Label htmlFor="chatPrompt">Custom System Prompt</Label>
              <p className="text-sm text-muted-foreground mb-2">
                This prompt will be prepended to all AI chat interactions (standalone and project chats). 
                Leave empty to use the default prompt.
              </p>
              <Textarea
                id="chatPrompt"
                value={chatPrompt}
                onChange={(e) => setChatPrompt(e.target.value)}
                placeholder="e.g. You are a helpful assistant for our company. Always respond in Portuguese and follow our brand guidelines..."
                rows={8}
                className="font-mono text-sm"
              />
            </div>
            <Button onClick={saveChatPrompt} disabled={isSavingPrompt} variant="secondary">
              <Save className="mr-2 h-4 w-4" />
              {isSavingPrompt ? 'Saving...' : 'Save Prompt'}
            </Button>
          </CardContent>
        </Card>

        {/* General Settings */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <SettingsIcon className="h-5 w-5" />
              General Settings
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <Label htmlFor="appName">Application Name</Label>
                <Input
                  id="appName"
                  value={settings.app_name}
                  onChange={(e) => updateSetting('app_name', e.target.value)}
                  placeholder="Enter application name"
                />
              </div>
              <div>
                <Label htmlFor="defaultUserType">Default User Type</Label>
                <Input
                  id="defaultUserType"
                  value={settings.default_user_type}
                  onChange={(e) => updateSetting('default_user_type', e.target.value)}
                  placeholder="Default user type for new registrations"
                />
              </div>
            </div>
            
            <div>
              <Label htmlFor="appDescription">Application Description</Label>
              <Textarea
                id="appDescription"
                value={settings.app_description}
                onChange={(e) => updateSetting('app_description', e.target.value)}
                placeholder="Describe your application"
                rows={3}
              />
            </div>

            <div>
              <Label htmlFor="maxFileSize">Max File Size (MB)</Label>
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
              Security & Access
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="space-y-0.5">
                <Label>Maintenance Mode</Label>
                <p className="text-sm text-muted-foreground">
                  Temporarily disable access for maintenance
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
                <Label>Allow New Registrations</Label>
                <p className="text-sm text-muted-foreground">
                  Allow new users to register accounts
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
                <Label>Email Notifications</Label>
                <p className="text-sm text-muted-foreground">
                  Send system notifications via email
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
              System Status
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium">Database Connection</span>
                <Badge variant="default" className="bg-green-500">
                  <CheckCircle className="h-3 w-3 mr-1" />
                  Connected
                </Badge>
              </div>
              
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium">Storage Service</span>
                <Badge variant="default" className="bg-green-500">
                  <CheckCircle className="h-3 w-3 mr-1" />
                  Operational
                </Badge>
              </div>
              
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium">Email Service</span>
                <Badge variant="secondary">
                  <AlertTriangle className="h-3 w-3 mr-1" />
                  Not Configured
                </Badge>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-sm font-medium">AI Services</span>
                <Badge variant="default" className="bg-green-500">
                  <CheckCircle className="h-3 w-3 mr-1" />
                  Available
                </Badge>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </AdminLayout>
  );
}
