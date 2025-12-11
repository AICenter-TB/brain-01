import { useState, useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { MessageCircle, Send, X, Loader2, RefreshCw } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { AudioRecorder } from "@/components/AudioRecorder";
import { FormattedText } from "@/components/FormattedText";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";

interface Agent {
  id: string;
  name: string;
  description: string | null;
  prompt: string | null;
}

interface AgentTestChatProps {
  agent: Agent;
  isOpen: boolean;
  onClose: () => void;
}

export function AgentTestChat({ agent, isOpen, onClose }: AgentTestChatProps) {
  const [messages, setMessages] = useState<Array<{ role: 'user' | 'assistant'; content: string }>>([]);
  const [inputMessage, setInputMessage] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [projects, setProjects] = useState<Array<{ id: string; nome: string }>>([]);
  const [selectedProjectId, setSelectedProjectId] = useState("");
  const [loadingProjects, setLoadingProjects] = useState(false);
  const { toast } = useToast();
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  // Load projects when dialog opens
  useEffect(() => {
    if (isOpen) {
      console.log('AgentTestChat opened, loading projects...');
      loadProjects();
      setMessages([]);
      setSelectedProjectId("");
      setInputMessage("");
    }
  }, [isOpen]);

  // Update initial message when project is selected
  useEffect(() => {
    if (selectedProjectId) {
      const selectedProject = projects.find(p => p.id === selectedProjectId);
      setMessages([{
        role: 'assistant',
        content: `Hello! I'm ${agent.name}. I'm now connected to project "${selectedProject?.nome}". ${agent.description || 'How can I help you analyze this project?'}`
      }]);
    }
  }, [selectedProjectId, agent.name, agent.description, projects]);

  const loadProjects = async () => {
    setLoadingProjects(true);
    try {
      console.log('Loading projects for AI Center...');
      
      // Try to get current user first
      const { data: user, error: userError } = await supabase.auth.getUser();
      
      if (userError) {
        console.error('User authentication error');
      }

      // Get projects - for AI Center users, they should be able to see all projects for testing
      const { data, error } = await supabase
        .from('projects')
        .select('id, nome, user_id')
        .order('created_at', { ascending: false });

      if (error) {
        console.error('Error loading projects:', error);
        // Try a more verbose error log
        toast({
          variant: "destructive",
          title: "Error loading projects", 
          description: `Failed to load projects: ${error.message}`
        });
      } else {
        console.log('Projects loaded successfully:', data?.length || 0, 'projects');
        setProjects(data || []);
        
        if (!data || data.length === 0) {
          toast({
            title: "No projects found",
            description: "No projects are available for testing. Please create a project first."
          });
        }
      }
    } catch (error) {
      console.error('Error loading projects:', error);
      toast({
        variant: "destructive",
        title: "Error loading projects",
        description: "Failed to load projects for testing."
      });
    } finally {
      setLoadingProjects(false);
    }
  };

  const sendMessage = async (messageOverride?: string) => {
    const messageToSend = messageOverride || inputMessage;
    if (!messageToSend.trim() || !selectedProjectId) return;

    const userMessage = messageToSend.trim();
    setInputMessage("");
    setMessages(prev => [...prev, { role: 'user', content: userMessage }]);
    setIsLoading(true);

    try {
      // Get project documents for context
      const { data: documents, error: documentsError } = await supabase
        .from('documents')
        .select('content')
        .eq('project_id', selectedProjectId);

      if (documentsError) {
        console.error('Error loading documents:', documentsError);
      }

      const documentsContext = documents?.map(doc => `[Documento: ${doc.content}]`).join('\n\n') || '';
      
      // Call the actual edge function
      const { data, error } = await supabase.functions.invoke('generate-agent-chat-response', {
        body: {
          agent_id: agent.id,
          project_id: selectedProjectId,
          user_message: userMessage,
          documents_context: documentsContext,
          chat_history: messages,
          generate_result: false,
          save_document: false
        }
      });

      if (error) {
        console.error('Error from edge function:', error);
        throw new Error(error.message || 'Failed to generate response');
      }

      if (!data) {
        throw new Error('No response data received from server');
      }

      if (!data.success) {
        throw new Error(data.error || 'Failed to generate response');
      }

      if (!data.response_content) {
        throw new Error('No response content received from agent');
      }

      setMessages(prev => [...prev, { 
        role: 'assistant', 
        content: data.response_content 
      }]);

      toast({
        title: "Response generated",
        description: "Agent responded successfully!"
      });

    } catch (error) {
      console.error('Error sending message:', error);
      const errorMessage = error instanceof Error ? error.message : 'Unknown error occurred';
      
      setMessages(prev => [...prev, { 
        role: 'assistant', 
        content: `Sorry, there was an error processing your message: ${errorMessage}. Please try again.` 
      }]);

      toast({
        variant: "destructive",
        title: "Error sending message",
        description: errorMessage
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  // Detecta se a mensagem pede confirmação
  const needsConfirmation = (content: string, index: number) => {
    return index === messages.length - 1 && 
      /posso prosseguir|pode prosseguir|deseja continuar|quer que eu continue|devo continuar|devo prosseguir|posso continuar|confirma|confirmar|gostaria que eu|quer que eu|deseja que eu|\?$/i.test(content);
  };

  const handleTranscription = (text: string) => {
    setInputMessage(text);
    toast({
      title: "Audio transcrito",
      description: "O texto foi adicionado ao campo de mensagem."
    });
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-2xl h-[600px] flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <MessageCircle className="w-5 h-5" />
            Test Chat - {agent.name}
          </DialogTitle>
        </DialogHeader>

        {/* Project Selection */}
        <div className="mb-4">
          <label className="text-sm font-medium text-foreground mb-2 block">
            Select Project for Testing
          </label>
          <div className="flex gap-2">
            <Select 
              value={selectedProjectId} 
              onValueChange={setSelectedProjectId}
              disabled={loadingProjects}
            >
              <SelectTrigger className="flex-1">
                <SelectValue placeholder={loadingProjects ? "Loading projects..." : "Choose a project"} />
              </SelectTrigger>
              <SelectContent>
                {loadingProjects ? (
                  <SelectItem value="loading" disabled>Loading projects...</SelectItem>
                ) : projects.length === 0 ? (
                  <SelectItem value="no-projects" disabled>No projects found</SelectItem>
                ) : (
                  projects.map((project) => (
                    <SelectItem key={project.id} value={project.id}>
                      {project.nome}
                    </SelectItem>
                  ))
                )}
              </SelectContent>
            </Select>
            <Button
              variant="outline"
              size="icon"
              onClick={loadProjects}
              disabled={loadingProjects}
              title="Reload projects"
            >
              <RefreshCw className={`w-4 h-4 ${loadingProjects ? 'animate-spin' : ''}`} />
            </Button>
          </div>
          {!selectedProjectId && (
            <p className="text-xs text-muted-foreground mt-1">
              Select a project to enable chat testing with vectorized data
            </p>
          )}
        </div>

        <div className="flex-1 flex flex-col gap-4 min-h-0">
          {/* Messages */}
          <ScrollArea className="flex-1 pr-2">
            <div className="space-y-4">
              {messages.map((message, index) => (
                <div
                  key={index}
                  className={`flex ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div className="flex flex-col gap-2">
                    <div
                      className={`max-w-[80%] rounded-lg p-4 ${
                        message.role === 'user'
                          ? 'bg-primary text-primary-foreground'
                          : 'bg-muted'
                      }`}
                    >
                      {message.role === 'assistant' ? (
                        <FormattedText text={message.content} />
                      ) : (
                        <p className="text-sm whitespace-pre-wrap">{message.content}</p>
                      )}
                    </div>
                    {message.role === 'assistant' && needsConfirmation(message.content, index) && (
                      <Button
                        variant="outline"
                        size="sm"
                        className="self-start gap-2 text-xs h-7 border-primary/50 text-primary hover:bg-primary hover:text-primary-foreground"
                        disabled={isLoading}
                        onClick={() => sendMessage("Sim, pode prosseguir.")}
                      >
                        Prossiga
                      </Button>
                    )}
                  </div>
                </div>
              ))}
              {isLoading && (
                <div className="flex justify-start">
                  <div className="bg-muted text-muted-foreground rounded-lg p-3">
                    <div className="flex items-center gap-2">
                      <div className="w-2 h-2 bg-current rounded-full animate-bounce" />
                      <div className="w-2 h-2 bg-current rounded-full animate-bounce delay-100" />
                      <div className="w-2 h-2 bg-current rounded-full animate-bounce delay-200" />
                    </div>
                  </div>
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>
          </ScrollArea>

          {/* Input */}
          <div className="flex gap-2 items-end">
            <Input
              value={inputMessage}
              onChange={(e) => setInputMessage(e.target.value)}
              onKeyPress={handleKeyPress}
              placeholder={selectedProjectId ? "Digite sua mensagem ou grave um áudio..." : "Selecione um projeto primeiro..."}
              disabled={isLoading || !selectedProjectId}
              className="flex-1"
            />
            <AudioRecorder 
              onTranscription={handleTranscription}
              disabled={!selectedProjectId || isLoading}
            />
            <Button 
              onClick={() => sendMessage()} 
              disabled={isLoading || !inputMessage.trim() || !selectedProjectId}
            >
              {isLoading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Send className="w-4 h-4" />
              )}
            </Button>
          </div>

          <div className="text-xs text-muted-foreground">
            <strong>Nota:</strong> Interface de teste usando respostas reais do agente com contexto do projeto.
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}