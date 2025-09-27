import { useState, useEffect } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { Sparkles, Loader2, ExternalLink } from "lucide-react";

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
    status: 'available'
  });
  const [isGeneratingIcon, setIsGeneratingIcon] = useState(false);
  const [currentIconUrl, setCurrentIconUrl] = useState<string | null>(null);

  const { toast } = useToast();
  const queryClient = useQueryClient();

  useEffect(() => {
    if (agent) {
      setFormData({
        name: agent.name,
        description: agent.description || '',
        category: agent.category,
        color: agent.color || '#6366f1',
        icon: agent.icon || 'brain',
        prompt: agent.prompt || '',
        capabilities: agent.capabilities?.join(', ') || '',
        status: agent.status
      });
      setCurrentIconUrl(agent.icone_url);
    } else {
      setFormData({
        name: '',
        description: '',
        category: '',
        color: '#6366f1',
        icon: 'brain',
        prompt: '',
        capabilities: '',
        status: 'available'
      });
      setCurrentIconUrl(null);
    }
  }, [agent]);

  const mutation = useMutation({
    mutationFn: async (data: typeof formData) => {
      const agentData = {
        name: data.name,
        description: data.description || null,
        category: data.category,
        color: data.color,
        icon: data.icon,
        prompt: data.prompt || null,
        capabilities: data.capabilities.split(',').map(c => c.trim()).filter(Boolean),
        status: data.status,
        icone_url: currentIconUrl || (agent?.icone_url || null)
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
    onSuccess: async (data) => {
      queryClient.invalidateQueries({ queryKey: ['ai-center-agents'] });
      
      // Only generate icon for new agents (not updates)
      if (!agent && data?.id) {
        await generateAgentIcon(data.id);
      } else {
        toast({
          title: agent ? "Agent updated" : "Agent created",
          description: agent ? "Agent has been updated successfully" : "New agent has been created successfully",
        });
        onClose();
      }
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Error saving agent",
        variant: "destructive",
      });
    }
  });

  const generateAgentIcon = async (agentId?: string) => {
    const targetId = agentId || agent?.id;
    if (!targetId) return;

    setIsGeneratingIcon(true);
    try {
      const { data, error } = await supabase.functions.invoke('generate-agent-icon', {
        body: {
          agentId: targetId,
          agentName: formData.name,
          agentDescription: formData.description,
          agentCategory: formData.category
        }
      });

      if (error) throw error;

      if (data.success) {
        setCurrentIconUrl(data.iconUrl);
        toast({
          title: "Icon generated successfully",
          description: "AI-generated icon has been saved for the agent."
        });
        queryClient.invalidateQueries({ queryKey: ['ai-center-agents'] });
        
        // If this was for a new agent, close the dialog
        if (!agent) {
          setTimeout(() => {
            onClose();
          }, 1000); // Give time to see the success message
        }
      } else {
        throw new Error(data.error || 'Failed to generate icon');
      }
    } catch (error) {
      console.error('Error generating icon:', error);
      toast({
        variant: "destructive",
        title: "Error generating icon",
        description: "Failed to generate AI icon. You can try again later."
      });
    } finally {
      setIsGeneratingIcon(false);
    }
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
        </DialogHeader>
        
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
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

          {/* AI Icon Section */}
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <Label>AI Generated Icon</Label>
              {agent && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => generateAgentIcon()}
                  disabled={isGeneratingIcon || !formData.name}
                >
                  {isGeneratingIcon ? (
                    <>
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                      Generating...
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4 mr-2" />
                      Generate New Icon
                    </>
                  )}
                </Button>
              )}
            </div>
            
            {currentIconUrl ? (
              <div className="flex items-center gap-4 p-4 border rounded-lg bg-muted/50">
                <img 
                  src={currentIconUrl} 
                  alt="Agent Icon" 
                  className="w-16 h-16 rounded-lg object-cover border"
                  onError={(e) => {
                    console.error('Error loading image:', currentIconUrl);
                    e.currentTarget.src = 'data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iNjQiIGhlaWdodD0iNjQiIHZpZXdCb3g9IjAgMCA2NCA2NCIgZmlsbD0ibm9uZSIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj4KPHJlY3Qgd2lkdGg9IjY0IiBoZWlnaHQ9IjY0IiBmaWxsPSIjZjNmNGY2Ii8+CjxwYXRoIGQ9Ik0yOCAyOGg4djhoLTh2LTh6IiBmaWxsPSIjOWNhM2FmIi8+Cjwvc3ZnPgo=';
                  }}
                />
                <div className="flex-1">
                  <p className="text-sm font-medium">AI Generated Icon</p>
                  <p className="text-xs text-muted-foreground">
                    Unique icon created with artificial intelligence
                  </p>
                  <p className="text-xs text-muted-foreground mt-1 font-mono">
                    {currentIconUrl?.slice(-20)}...
                  </p>
                </div>
              </div>
            ) : (
              <div className="p-4 border-2 border-dashed rounded-lg text-center text-muted-foreground">
                <Sparkles className="w-8 h-8 mx-auto mb-2 opacity-50" />
                <p className="text-sm">
                  {agent ? "No icon generated yet" : "Icon will be generated automatically after creation"}
                </p>
              </div>
            )}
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
              disabled={mutation.isPending || isGeneratingIcon}
            >
              {mutation.isPending ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Saving...
                </>
              ) : isGeneratingIcon ? (
                <>
                  <Sparkles className="w-4 h-4 mr-2" />
                  Generating Icon...
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4 mr-2" />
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