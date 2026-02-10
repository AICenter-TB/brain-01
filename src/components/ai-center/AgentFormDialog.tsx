import { useState, useEffect } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { Loader2, ExternalLink, Upload, X, Trash2, Zap } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";

interface Agent {
  id: string;
  name: string;
  description: string | null;
  category: string;
  status: string;
  capabilities: string[];
  color: string | null;
  icon: string | null;
  prompt: string | null;
  icone_url: string | null;
  agent_type: string;
  is_plus?: boolean;
  plus_dependencies?: string[];
}

interface AgentFormDialogProps {
  isOpen: boolean;
  onClose: () => void;
  agent: Agent | null;
}

const AGENT_CATEGORIES = [
  'Marketing',
  'Sales', 
  'Customer Service',
  'Analysis',
  'Content Creation',
  'Planning',
  'Research',
  'Other'
];

const AVAILABLE_COLORS = [
  '#6366f1', '#8b5cf6', '#06b6d4', '#10b981', 
  '#f59e0b', '#ef4444', '#ec4899', '#84cc16'
];

export function AgentFormDialog({ isOpen, onClose, agent }: AgentFormDialogProps) {
  const [formData, setFormData] = useState({
    name: '',
    description: '',
    category: '',
    color: '#6366f1',
    icon: 'brain',
    prompt: '',
    capabilities: '',
    status: 'available',
    agent_type: 'internal',
    is_plus: false,
    plus_dependencies: [] as string[],
  });
  const [isUploadingIcon, setIsUploadingIcon] = useState(false);
  const [currentIconUrl, setCurrentIconUrl] = useState<string | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);

  // Fetch all agents for plus_dependencies selection
  const { data: allAgents } = useQuery({
    queryKey: ['all-agents-for-deps'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('agents')
        .select('id, name, category')
        .order('name');
      if (error) throw error;
      return data || [];
    },
    enabled: isOpen,
  });

  const { toast } = useToast();
  const queryClient = useQueryClient();

  useEffect(() => {
    if (agent) {
      setFormData({
        name: agent.name,
        description: agent.description || '',
        category: agent.category || '',
        color: agent.color || '#6366f1',
        icon: agent.icon || 'brain',
        prompt: agent.prompt || '',
        capabilities: agent.capabilities?.join(', ') || '',
        status: agent.status,
        agent_type: agent.agent_type || 'internal',
        is_plus: agent.is_plus || false,
        plus_dependencies: agent.plus_dependencies || [],
      });
      setCurrentIconUrl(agent.icone_url);
      setSelectedFile(null);
    } else {
      setFormData({
        name: '',
        description: '',
        category: '',
        color: '#6366f1',
        icon: 'brain',
        prompt: '',
        capabilities: '',
        status: 'available',
        agent_type: 'internal',
        is_plus: false,
        plus_dependencies: [],
      });
      setCurrentIconUrl(null);
      setSelectedFile(null);
    }
  }, [agent, isOpen]);

  const mutation = useMutation({
    mutationFn: async (data: typeof formData) => {
      let iconUrl = currentIconUrl || (agent?.icone_url || null);
      
      // Upload icon if a file was selected
      if (selectedFile) {
        const fileExt = selectedFile.name.split('.').pop();
        const fileName = `agent-icons/${crypto.randomUUID()}.${fileExt}`;
        
        const { error: uploadError } = await supabase.storage
          .from('agent-documents')
          .upload(fileName, selectedFile, {
            cacheControl: '3600',
            upsert: false
          });

        if (uploadError) throw uploadError;

        const { data: { publicUrl } } = supabase.storage
          .from('agent-documents')
          .getPublicUrl(fileName);

        iconUrl = publicUrl;
      }

      const agentData = {
        name: data.name,
        description: data.description || null,
        category: data.category,
        color: data.color,
        icon: data.icon,
        prompt: data.prompt || null,
        capabilities: data.capabilities.split(',').map(c => c.trim()).filter(Boolean),
        status: data.status,
        icone_url: iconUrl,
        agent_type: data.agent_type,
        is_plus: data.is_plus,
        plus_dependencies: data.is_plus ? data.plus_dependencies : [],
      };

      if (agent) {
        const { error } = await supabase
          .from('agents')
          .update(agentData)
          .eq('id', agent.id);
        if (error) throw error;
        return null;
      } else {
        const { data: insertData, error } = await supabase
          .from('agents')
          .insert(agentData)
          .select('id')
          .single();
        if (error) throw error;
        return insertData;
      }
    },
    onSuccess: async () => {
      queryClient.invalidateQueries({ queryKey: ['ai-center-agents'] });
      queryClient.invalidateQueries({ queryKey: ['methodologies-hierarchy'] });
      toast({
        title: agent ? "Agent updated" : "Agent created",
        description: agent ? "Agent has been updated successfully" : "New agent has been created successfully",
      });
      onClose();
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Error saving agent",
        variant: "destructive",
      });
    }
  });

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      // Validate file type
      if (!file.type.startsWith('image/')) {
        toast({
          title: "Invalid file",
          description: "Please select an image file",
          variant: "destructive",
        });
        return;
      }

      // Validate file size (max 2MB)
      if (file.size > 2 * 1024 * 1024) {
        toast({
          title: "File too large",
          description: "Please select an image smaller than 2MB",
          variant: "destructive",
        });
        return;
      }

      setSelectedFile(file);
      
      // Create preview URL
      const reader = new FileReader();
      reader.onloadend = () => {
        setCurrentIconUrl(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleRemoveIcon = () => {
    setSelectedFile(null);
    setCurrentIconUrl(null);
  };

  const handleClearIcon = async () => {
    if (agent?.id) {
      const { error } = await supabase
        .from('agents')
        .update({ icone_url: null })
        .eq('id', agent.id);
      
      if (error) {
        toast({
          title: "Error",
          description: "Error clearing icon",
          variant: "destructive",
        });
        return;
      }
      
      queryClient.invalidateQueries({ queryKey: ['ai-center-agents'] });
      toast({
        title: "Icon cleared",
        description: "Agent icon has been removed successfully",
      });
    }
    setCurrentIconUrl(null);
    setSelectedFile(null);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name || !formData.category) {
      toast({
        title: "Required fields",
        description: "Name and category are required",
        variant: "destructive",
      });
      return;
    }
    mutation.mutate(formData);
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {agent ? 'Edit Agent' : 'New Agent'}
          </DialogTitle>
          <DialogDescription>
            {agent ? 'Update the agent information below' : 'Create a new AI agent by filling in the details below'}
          </DialogDescription>
        </DialogHeader>
        
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-3 gap-4">
            <div>
              <Label htmlFor="name">Name *</Label>
              <Input
                id="name"
                value={formData.name}
                onChange={(e) => setFormData(prev => ({ ...prev, name: e.target.value }))}
                placeholder="Agent name"
                required
              />
            </div>
            
            <div>
              <Label htmlFor="category">Category *</Label>
              <Select 
                value={formData.category} 
                onValueChange={(value) => setFormData(prev => ({ ...prev, category: value }))}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select a category" />
                </SelectTrigger>
                <SelectContent>
                  {AGENT_CATEGORIES.map(category => (
                    <SelectItem key={category} value={category}>
                      {category}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label htmlFor="agent-type">Type *</Label>
              <Select 
                value={formData.agent_type} 
                onValueChange={(value) => setFormData(prev => ({ ...prev, agent_type: value }))}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select type" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="internal">Internal</SelectItem>
                  <SelectItem value="external">External</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div>
            <Label htmlFor="description">Description</Label>
            <Textarea
              id="description"
              value={formData.description}
              onChange={(e) => setFormData(prev => ({ ...prev, description: e.target.value }))}
              placeholder="Agent description"
              rows={3}
            />
          </div>

          <div>
            <Label htmlFor="prompt">System Prompt</Label>
            <Textarea
              id="prompt"
              value={formData.prompt}
              onChange={(e) => setFormData(prev => ({ ...prev, prompt: e.target.value }))}
              placeholder="Prompt that defines the agent's behavior"
              rows={5}
            />
          </div>

          <div>
            <Label htmlFor="capabilities">Capabilities</Label>
            <Input
              id="capabilities"
              value={formData.capabilities}
              onChange={(e) => setFormData(prev => ({ ...prev, capabilities: e.target.value }))}
              placeholder="Capabilities separated by commas"
            />
          </div>

          {/* Icon Upload Section */}
          <div className="space-y-4 p-4 border rounded-lg bg-muted/30">
            <div className="flex items-center justify-between">
              <Label className="text-base font-semibold">Agent Icon (icone_url)</Label>
              {currentIconUrl && (
                <div className="flex gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleRemoveIcon}
                  >
                    <X className="w-4 h-4 mr-2" />
                    Cancel
                  </Button>
                  <Button
                    type="button"
                    variant="destructive"
                    size="sm"
                    onClick={handleClearIcon}
                  >
                    <Trash2 className="w-4 h-4 mr-2" />
                    Clear from Database
                  </Button>
                </div>
              )}
            </div>
            
            {currentIconUrl ? (
              <div className="flex items-center gap-4 p-4 border rounded-lg bg-background">
                <img 
                  src={currentIconUrl} 
                  alt="Agent Icon" 
                  className="w-20 h-20 rounded-lg object-cover border-2"
                  onError={(e) => {
                    console.error('Error loading image:', currentIconUrl);
                    e.currentTarget.src = 'data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iNjQiIGhlaWdodD0iNjQiIHZpZXdCb3g9IjAgMCA2NCA2NCIgZmlsbD0ibm9uZSIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj4KPHJlY3Qgd2lkdGg9IjY0IiBoZWlnaHQ9IjY0IiBmaWxsPSIjZjNmNGY2Ii8+CjxwYXRoIGQ9Ik0yOCAyOGg4djhoLTh2LTh6IiBmaWxsPSIjOWNhM2FmIi8+Cjwvc3ZnPgo=';
                  }}
                />
                <div className="flex-1">
                  <p className="text-sm font-semibold">Current Icon</p>
                  <p className="text-xs text-muted-foreground break-all">
                    {selectedFile ? selectedFile.name : (currentIconUrl.length > 50 ? currentIconUrl.substring(0, 50) + '...' : currentIconUrl)}
                  </p>
                </div>
              </div>
            ) : (
              <div className="p-6 border-2 border-dashed rounded-lg text-center bg-background">
                <Upload className="w-10 h-10 mx-auto mb-3 text-muted-foreground" />
                <p className="text-sm font-medium mb-1">
                  No icon uploaded
                </p>
                <p className="text-xs text-muted-foreground mb-2">
                  Upload an icon to customize the agent's appearance
                </p>
                <p className="text-xs text-muted-foreground">
                  PNG, JPG or WEBP (max 2MB)
                </p>
              </div>
            )}

            <div>
              <Label htmlFor="icon-upload" className="text-sm text-muted-foreground">
                Select new icon file
              </Label>
              <Input
                id="icon-upload"
                type="file"
                accept="image/*"
                onChange={handleFileSelect}
                className="cursor-pointer mt-2"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-4">
            <div>
              <Label htmlFor="color">Color</Label>
              <div className="flex gap-2 mt-2">
                {AVAILABLE_COLORS.map(color => (
                  <button
                    key={color}
                    type="button"
                    className={`w-8 h-8 rounded-full border-2 ${
                      formData.color === color ? 'border-foreground' : 'border-transparent'
                    }`}
                    style={{ backgroundColor: color }}
                    onClick={() => setFormData(prev => ({ ...prev, color }))}
                  />
                ))}
              </div>
            </div>

            <div>
              <Label htmlFor="icon">Icon</Label>
              <div className="space-y-2">
                <Input
                  id="icon"
                  value={formData.icon}
                  onChange={(e) => setFormData(prev => ({ ...prev, icon: e.target.value }))}
                  placeholder="Icon name (lucide-react)"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="w-full text-xs"
                  onClick={() => window.open('https://lucide.dev/icons', '_blank')}
                >
                  <ExternalLink className="w-3 h-3 mr-1" />
                  Browse Icons
                </Button>
              </div>
            </div>

            <div>
              <Label htmlFor="status">Status</Label>
              <Select 
                value={formData.status} 
                onValueChange={(value) => setFormData(prev => ({ ...prev, status: value }))}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="available">Active</SelectItem>
                  <SelectItem value="disabled">Inactive</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Agent Plus Section */}
          <div className="space-y-3 p-4 border rounded-lg bg-muted/30">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Zap className="w-4 h-4 text-amber-500" />
                <Label className="text-base font-semibold">Agent Plus</Label>
              </div>
              <Switch
                checked={formData.is_plus}
                onCheckedChange={(checked) => setFormData(prev => ({ ...prev, is_plus: checked, plus_dependencies: checked ? prev.plus_dependencies : [] }))}
              />
            </div>
            <p className="text-xs text-muted-foreground">
              Plus agents require other agents to have completed their stages before they can act in a project.
            </p>

            {formData.is_plus && (
              <div className="space-y-2 mt-2">
                <Label className="text-sm">Required agents (dependencies)</Label>
                <div className="max-h-48 overflow-y-auto space-y-1 border rounded-md p-2 bg-background">
                  {allAgents
                    ?.filter(a => a.id !== agent?.id)
                    .map(a => (
                      <label key={a.id} className="flex items-center gap-2 p-1.5 rounded hover:bg-muted cursor-pointer">
                        <Checkbox
                          checked={formData.plus_dependencies.includes(a.id)}
                          onCheckedChange={(checked) => {
                            setFormData(prev => ({
                              ...prev,
                              plus_dependencies: checked
                                ? [...prev.plus_dependencies, a.id]
                                : prev.plus_dependencies.filter(id => id !== a.id)
                            }));
                          }}
                        />
                        <span className="text-sm">{a.name}</span>
                        <Badge variant="outline" className="text-[10px] ml-auto">{a.category}</Badge>
                      </label>
                    ))}
                </div>
                {formData.plus_dependencies.length > 0 && (
                  <p className="text-xs text-muted-foreground">
                    {formData.plus_dependencies.length} agent(s) selected as dependencies
                  </p>
                )}
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-4">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button 
              type="submit" 
              disabled={mutation.isPending || isUploadingIcon}
            >
              {mutation.isPending || isUploadingIcon ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  {isUploadingIcon ? 'Uploading...' : 'Saving...'}
                </>
              ) : (
                <>
                  {agent ? 'Update' : 'Create'} Agent
                </>
              )}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}