import { useState, useEffect } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useSecureAuth } from "@/hooks/useSecureAuth";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { Loader2, ExternalLink, Upload, X, Trash2, ShieldCheck, Search } from "lucide-react";

interface ExternalPrompts {
  context_synthesis?: string;
  query_optimization?: string;
  web_research?: string;
  final_formatting?: string;
}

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
  plus_dependencies?: string[];
  external_prompts?: ExternalPrompts;
}

interface AgentFormDialogProps {
  isOpen: boolean;
  onClose: () => void;
  agent: Agent | null;
  onCreated?: (agentId: string) => void;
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

export function AgentFormDialog({ isOpen, onClose, agent, onCreated }: AgentFormDialogProps) {
  const { user } = useSecureAuth();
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
  });
  const [externalPrompts, setExternalPrompts] = useState<ExternalPrompts>({
    context_synthesis: '',
    query_optimization: '',
    web_research: '',
    final_formatting: '',
  });
  const [selectedDependencies, setSelectedDependencies] = useState<string[]>([]);
  const [depSearchQuery, setDepSearchQuery] = useState('');
  const [isUploadingIcon, setIsUploadingIcon] = useState(false);
  const [currentIconUrl, setCurrentIconUrl] = useState<string | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);

  const { toast } = useToast();
  const queryClient = useQueryClient();

  // Fetch all agents for dependency selection
  const { data: allAgents } = useQuery({
    queryKey: ['all-agents-for-deps'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('agents')
        .select('id, name, category, color, icone_url')
        .order('name');
      if (error) throw error;
      return data || [];
    },
    enabled: isOpen,
  });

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
      });
      const ep = (agent.external_prompts || {}) as ExternalPrompts;
      setExternalPrompts({
        context_synthesis: ep.context_synthesis || '',
        query_optimization: ep.query_optimization || '',
        web_research: ep.web_research || '',
        final_formatting: ep.final_formatting || '',
      });
      setCurrentIconUrl(agent.icone_url);
      setSelectedFile(null);
      setSelectedDependencies(agent.plus_dependencies || []);
      setDepSearchQuery('');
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
      });
      setExternalPrompts({
        context_synthesis: '',
        query_optimization: '',
        web_research: '',
        final_formatting: '',
      });
      setCurrentIconUrl(null);
      setSelectedFile(null);
      setSelectedDependencies([]);
      setDepSearchQuery('');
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

      const agentData: Record<string, any> = {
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
        plus_dependencies: selectedDependencies,
      };

      // Include external_prompts for external agents
      if (data.agent_type === 'external') {
        agentData.external_prompts = externalPrompts;
      }

      if (agent) {
        const { error } = await supabase
          .from('agents')
          .update(agentData as any)
          .eq('id', agent.id);
        if (error) throw error;
        return null;
      } else {
        // Stamp ownership on insert; project_id stays NULL (admin template)
        agentData.created_by = user?.id || null;
        agentData.project_id = null;
        const { data: insertData, error } = await supabase
          .from('agents')
          .insert(agentData as any)
          .select('id')
          .single();
        if (error) throw error;
        return insertData;
      }
    },
    onSuccess: async (result) => {
      queryClient.invalidateQueries({ queryKey: ['ai-center-agents'] });
      queryClient.invalidateQueries({ queryKey: ['methodologies-hierarchy'] });
      queryClient.invalidateQueries({ queryKey: ['all-agents-list'] });
      toast({
        title: agent ? "Agent updated" : "Agent created",
        description: agent ? "Agent has been updated successfully" : "New agent has been created successfully",
      });
      // If newly created and callback provided, pass the new agent ID
      if (!agent && result?.id && onCreated) {
        onCreated(result.id);
      }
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

          {formData.agent_type === 'external' ? (
            <div className="space-y-4 p-4 border rounded-lg bg-muted/30">
              <Label className="text-base font-semibold">External Pipeline Prompts</Label>
              <p className="text-xs text-muted-foreground">
                Configure the prompts for each stage of the Perplexity research pipeline. Leave empty to use defaults.
              </p>

              <div>
                <Label htmlFor="prompt">Base System Prompt</Label>
                <Textarea
                  id="prompt"
                  value={formData.prompt}
                  onChange={(e) => setFormData(prev => ({ ...prev, prompt: e.target.value }))}
                  placeholder="Base prompt that defines the agent's role and expertise"
                  rows={3}
                />
              </div>

              <div>
                <Label htmlFor="ep-context">Stage 1 — Context Synthesis</Label>
                <Textarea
                  id="ep-context"
                  value={externalPrompts.context_synthesis || ''}
                  onChange={(e) => setExternalPrompts(prev => ({ ...prev, context_synthesis: e.target.value }))}
                  placeholder="How to summarize project context before research. Default: 'Create a concise, focused summary capturing the most relevant points...'"
                  rows={3}
                />
              </div>

              <div>
                <Label htmlFor="ep-query">Stage 2 — Query Optimization</Label>
                <Textarea
                  id="ep-query"
                  value={externalPrompts.query_optimization || ''}
                  onChange={(e) => setExternalPrompts(prev => ({ ...prev, query_optimization: e.target.value }))}
                  placeholder="How to format the search query for Perplexity. Default: 'Format user requests into effective, focused search queries.'"
                  rows={3}
                />
              </div>

              <div>
                <Label htmlFor="ep-research">Stage 3 — Web Research</Label>
                <Textarea
                  id="ep-research"
                  value={externalPrompts.web_research || ''}
                  onChange={(e) => setExternalPrompts(prev => ({ ...prev, web_research: e.target.value }))}
                  placeholder="Instruction sent to Perplexity. Default: 'Provide comprehensive, detailed and accurate information based on current online data...'"
                  rows={3}
                />
              </div>

              <div>
                <Label htmlFor="ep-format">Stage 4 — Final Formatting</Label>
                <Textarea
                  id="ep-format"
                  value={externalPrompts.final_formatting || ''}
                  onChange={(e) => setExternalPrompts(prev => ({ ...prev, final_formatting: e.target.value }))}
                  placeholder="How to organize and format the research results. Default: 'Organize and format the research results in a clear and professional manner using Markdown...'"
                  rows={3}
                />
              </div>
            </div>
          ) : (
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
          )}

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

          {/* Execution Dependencies Section */}
          <div className="space-y-3 p-4 border rounded-lg bg-muted/30">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-muted-foreground" />
              <Label className="text-base font-semibold">Execution Dependencies</Label>
            </div>
            <p className="text-xs text-muted-foreground">
              Select agents that must be executed before this one can run.
            </p>

            {selectedDependencies.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pb-2">
                {selectedDependencies.map(depId => {
                  const depAgent = allAgents?.find(a => a.id === depId);
                  return (
                    <Badge key={depId} variant="secondary" className="gap-1 pr-1">
                      <span className="text-xs">{depAgent?.name || depId.slice(0, 8)}</span>
                      <button
                        type="button"
                        className="ml-0.5 rounded-full hover:bg-destructive/20 p-0.5"
                        onClick={() => setSelectedDependencies(prev => prev.filter(id => id !== depId))}
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </Badge>
                  );
                })}
              </div>
            )}

            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-muted-foreground" />
              <Input
                placeholder="Search agents..."
                value={depSearchQuery}
                onChange={(e) => setDepSearchQuery(e.target.value)}
                className="pl-8 h-9 text-sm"
              />
            </div>

            <ScrollArea className="max-h-40 border rounded-md bg-background">
              <div className="p-1.5 space-y-0.5">
                {(allAgents || [])
                  .filter(a => a.id !== agent?.id)
                  .filter(a => !depSearchQuery || a.name.toLowerCase().includes(depSearchQuery.toLowerCase()) || a.category.toLowerCase().includes(depSearchQuery.toLowerCase()))
                  .map(a => {
                    const isChecked = selectedDependencies.includes(a.id);
                    return (
                      <label
                        key={a.id}
                        className="flex items-center gap-2.5 px-2 py-1.5 rounded-md hover:bg-muted/60 cursor-pointer transition-colors"
                      >
                        <Checkbox
                          checked={isChecked}
                          onCheckedChange={(checked) => {
                            if (checked) {
                              setSelectedDependencies(prev => [...prev, a.id]);
                            } else {
                              setSelectedDependencies(prev => prev.filter(id => id !== a.id));
                            }
                          }}
                        />
                        <div className="w-6 h-6 rounded-md flex items-center justify-center overflow-hidden shrink-0" style={{ backgroundColor: a.color || '#6366f1' }}>
                          {a.icone_url ? (
                            <img src={a.icone_url} alt="" className="w-full h-full object-cover" />
                          ) : (
                            <span className="text-white text-[9px] font-bold">{a.name.charAt(0)}</span>
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <span className="text-sm font-medium truncate block">{a.name}</span>
                          <span className="text-[10px] text-muted-foreground">{a.category}</span>
                        </div>
                      </label>
                    );
                  })}
              </div>
            </ScrollArea>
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