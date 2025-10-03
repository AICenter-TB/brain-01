import { useState, useEffect, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { MessageCircle, Send, Loader2, FileText, FileCheck, X, Upload } from "lucide-react";
import { FormattedText } from "@/components/FormattedText";
import { AudioRecorder } from "@/components/AudioRecorder";

interface ChatMessage {
  id: string;
  content: string;
  role: 'user' | 'assistant';
  timestamp: Date;
}

interface Agent {
  id: string;
  name: string;
  description: string;
  category: string;
  icon: string;
  color: string;
  icone_url?: string;
}

interface AgentDocument {
  id: string;
  title: string;
  content: string;
  document_type: string;
  created_at: string;
  agent_id: string;
  agents?: {
    name: string;
  } | null;
}

interface AgentProjectChatProps {
  agent: Agent;
  projectId: string;
  isOpen: boolean;
  onClose: () => void;
  onNewResult?: () => void;
}

export function AgentProjectChat({ agent, projectId, isOpen, onClose, onNewResult }: AgentProjectChatProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [newMessage, setNewMessage] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [generateDocument, setGenerateDocument] = useState(false);
  const [projectDocuments, setProjectDocuments] = useState<AgentDocument[]>([]);
  const [selectedDocuments, setSelectedDocuments] = useState<string[]>([]);
  const { user } = useAuth();
  const { toast } = useToast();
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    if (isOpen) {
      loadProjectDocuments();
      loadChatHistory();
    }
  }, [isOpen, projectId, agent.id]);

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const loadProjectDocuments = async () => {
    try {
      // Load generated documents
      const { data: generatedDocs, error: generatedError } = await supabase
        .from('agent_documents')
        .select(`
          id,
          title,
          content,
          document_type,
          created_at,
          agent_id,
          agents (
            name
          )
        `)
        .eq('project_id', projectId)
        .order('created_at', { ascending: false });

      if (generatedError) throw generatedError;
      
      // Load uploaded documents
      const { data: uploadedDocs, error: uploadedError } = await supabase
        .from('project_uploaded_documents')
        .select('*')
        .eq('project_id', projectId)
        .order('created_at', { ascending: false });

      if (uploadedError) throw uploadedError;

      // Format generated documents
      const formattedGenerated = (generatedDocs || []).map(doc => ({
        ...doc,
        agents: Array.isArray(doc.agents) && doc.agents.length > 0 ? doc.agents[0] : null
      }));

      // Format uploaded documents
      const formattedUploaded = (uploadedDocs || []).map(doc => ({
        id: doc.id,
        title: doc.title,
        content: doc.content || '',
        document_type: 'uploaded',
        created_at: doc.created_at,
        agent_id: '',
        agents: null
      }));
      
      // Combine both
      setProjectDocuments([...formattedGenerated, ...formattedUploaded]);
    } catch (error) {
      console.error('Error loading documents:', error);
    }
  };

  const loadChatHistory = async () => {
    try {
      const { data, error } = await supabase
        .from('agent_chat_messages')
        .select('*')
        .eq('project_id', projectId)
        .eq('agent_id', agent.id)
        .order('created_at', { ascending: true });

      if (error) throw error;

      const chatMessages: ChatMessage[] = (data || []).map(msg => ({
        id: msg.id,
        content: msg.content,
        role: msg.role as 'user' | 'assistant',
        timestamp: new Date(msg.created_at)
      }));

      setMessages(chatMessages);
    } catch (error) {
      console.error('Error loading chat history:', error);
    }
  };

  const handleSendMessage = async () => {
    if (!newMessage.trim() || !user) return;

    const userMessage: ChatMessage = {
      id: `temp-${Date.now()}`,
      content: newMessage,
      role: 'user',
      timestamp: new Date()
    };

    setMessages(prev => [...prev, userMessage]);
    setNewMessage("");
    setIsLoading(true);

    try {
      // Get selected documents content
      const selectedDocsContent = projectDocuments
        .filter(doc => selectedDocuments.includes(doc.id))
        .map(doc => ({
          title: doc.title,
          content: doc.content,
          type: doc.document_type,
          agent_name: doc.agents?.name
        }));

      const chatHistory = messages.map(msg => ({
        role: msg.role,
        content: msg.content
      }));

      // Save user message
      await supabase.from('agent_chat_messages').insert({
        project_id: projectId,
        agent_id: agent.id,
        user_id: user.id,
        role: 'user',
        content: userMessage.content,
        selected_documents: selectedDocuments
      });

      const { data, error } = await supabase.functions.invoke('generate-agent-chat-response', {
        body: {
          agent_id: agent.id,
          project_id: projectId,
          user_message: userMessage.content,
          document_context: selectedDocsContent,
          chat_history: chatHistory,
          selected_documents: selectedDocuments,
          save_as_document: generateDocument
        }
      });

      if (error) throw error;

      const responseContent = data?.response_content || data?.content;

      if (responseContent) {
        const assistantMessage: ChatMessage = {
          id: `assistant-${Date.now()}`,
          content: responseContent,
          role: 'assistant',
          timestamp: new Date()
        };
        setMessages(prev => [...prev, assistantMessage]);
        
        // Save assistant message
        await supabase.from('agent_chat_messages').insert({
          project_id: projectId,
          agent_id: agent.id,
          user_id: user.id,
          role: 'assistant',
          content: responseContent,
          selected_documents: selectedDocuments
        });

        if (generateDocument && data?.document_id) {
          toast({
            title: "Documento gerado",
            description: "O documento foi criado com sucesso",
          });
          await loadProjectDocuments();
          onNewResult?.();
        } else {
          toast({
            title: "Resposta recebida",
            description: "O agente respondeu sua mensagem",
          });
        }
      }
    } catch (error: any) {
      console.error('Error sending message:', error);
      toast({
        title: "Erro",
        description: "Falha ao enviar mensagem. Tente novamente.",
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  const toggleDocument = (docId: string) => {
    setSelectedDocuments(prev => 
      prev.includes(docId) 
        ? prev.filter(id => id !== docId)
        : [...prev, docId]
    );
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-6xl h-[90vh] w-[95vw] flex flex-col overflow-hidden p-0">
        <DialogHeader className="pb-4 border-b px-6 pt-6">
          <div className="flex items-center justify-between gap-2">
            <DialogTitle className="flex items-center gap-2 md:gap-3 flex-1 min-w-0">
              <div className="w-8 h-8 md:w-10 md:h-10 rounded-lg flex items-center justify-center text-white text-sm font-semibold overflow-hidden shrink-0" style={{ backgroundColor: agent.color }}>
                {agent.icone_url ? (
                  <img 
                    src={agent.icone_url} 
                    alt={agent.name}
                    className="w-full h-full object-cover"
                    onError={(e) => {
                      const target = e.target as HTMLImageElement;
                      target.style.display = 'none';
                      const parent = target.parentElement!;
                      parent.innerHTML = agent.name.charAt(0);
                    }}
                  />
                ) : (
                  agent.name.charAt(0)
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="truncate">{agent.name}</div>
                <p className="text-sm text-muted-foreground font-normal hidden md:block truncate">{agent.description}</p>
              </div>
              <Badge variant="secondary" className="hidden sm:inline-flex">{agent.category}</Badge>
            </DialogTitle>
            <Button variant="ghost" size="icon" onClick={onClose} className="shrink-0">
              <X className="h-4 w-4" />
            </Button>
          </div>
        </DialogHeader>

        <div className="flex-1 flex flex-col lg:flex-row gap-4 min-h-0 overflow-hidden px-6 pb-6">
          {/* Chat Area */}
          <div className="flex-1 flex flex-col min-h-0 overflow-hidden min-w-0">

            <ScrollArea className="flex-1 p-4 border rounded-lg">
              <div className="space-y-4">
                {messages.length === 0 ? (
                  <div className="text-center text-muted-foreground py-8">
                    <MessageCircle className="h-12 w-12 mx-auto mb-4 opacity-50" />
                    <p className="font-medium mb-2">Inicie uma conversa com {agent.name}</p>
                    <p className="text-sm">O agente tem acesso aos dados vetorizados do projeto e aos documentos que você selecionar.</p>
                  </div>
                ) : (
                  messages.map((message) => (
                    <div key={message.id}>
                      <div className={`flex ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                        <div className={`max-w-[80%] rounded-lg px-4 py-2 ${
                          message.role === 'user'
                            ? 'bg-primary text-primary-foreground'
                            : 'bg-muted'
                        }`}>
                          {message.role === 'assistant' ? (
                            <FormattedText text={message.content} />
                          ) : (
                            <p className="text-sm">{message.content}</p>
                          )}
                          <p className="text-xs opacity-70 mt-1">
                            {message.timestamp.toLocaleTimeString()}
                          </p>
                        </div>
                      </div>
                    </div>
                  ))
                )}
                {isLoading && (
                  <div className="flex justify-start">
                    <div className="bg-muted rounded-lg p-3">
                      <Loader2 className="h-4 w-4 animate-spin" />
                    </div>
                  </div>
                )}
                <div ref={messagesEndRef} />
              </div>
            </ScrollArea>

            {/* Message Input with Document Generation Toggle */}
            <div className="space-y-3 mt-4">
              <div className="flex items-center space-x-2 px-1">
                <Switch
                  id="generate-document"
                  checked={generateDocument}
                  onCheckedChange={setGenerateDocument}
                />
                <Label htmlFor="generate-document" className="text-sm cursor-pointer">
                  {generateDocument ? (
                    <span className="flex items-center gap-2">
                      <FileCheck className="h-4 w-4 text-green-600" />
                      Gerar documento com a resposta
                    </span>
                  ) : (
                    <span className="flex items-center gap-2">
                      <MessageCircle className="h-4 w-4" />
                      Apenas conversar
                    </span>
                  )}
                </Label>
              </div>
              
              <div className="flex gap-2">
                <Input
                  placeholder="Digite sua mensagem ou use o microfone..."
                  value={newMessage}
                  onChange={(e) => setNewMessage(e.target.value)}
                  onKeyPress={(e) => e.key === 'Enter' && !e.shiftKey && handleSendMessage()}
                  disabled={isLoading}
                  className="flex-1"
                />
                <AudioRecorder 
                  onTranscription={(text) => setNewMessage(prev => prev + (prev ? ' ' : '') + text)}
                />
                <Button 
                  onClick={handleSendMessage} 
                  disabled={isLoading || !newMessage.trim()}
                >
                  {isLoading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Send className="h-4 w-4" />
                  )}
                </Button>
              </div>
            </div>
          </div>

          {/* Documents Sidebar */}
          {projectDocuments.length > 0 && (
            <div className="w-full lg:w-80 flex flex-col min-h-0 overflow-hidden lg:border-l lg:pl-4 border-t lg:border-t-0 pt-4 lg:pt-0">
              <div className="mb-3">
                <h3 className="text-sm font-semibold mb-1 flex items-center gap-2">
                  <FileText className="h-4 w-4" />
                  Documentos Disponíveis
                </h3>
                <p className="text-xs text-muted-foreground">
                  Selecione os documentos que o agente deve considerar
                </p>
              </div>
              
              <ScrollArea className="flex-1 max-h-48 lg:max-h-full">
                <div className="space-y-2 pr-2">
                  {projectDocuments.map((doc) => (
                    <div
                      key={doc.id}
                      className={`flex items-start gap-3 p-3 rounded-lg border cursor-pointer transition-colors ${
                        selectedDocuments.includes(doc.id)
                          ? 'bg-primary/10 border-primary'
                          : 'hover:bg-muted'
                      }`}
                      onClick={() => toggleDocument(doc.id)}
                    >
                      <Checkbox 
                        checked={selectedDocuments.includes(doc.id)}
                        className="mt-0.5"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-2 mb-1">
                          <p className="text-sm font-medium truncate">
                            {doc.title}
                          </p>
                          <Badge 
                            variant={doc.document_type === 'uploaded' ? 'default' : 'secondary'}
                            className="text-[10px] px-1.5 py-0 shrink-0"
                          >
                            {doc.document_type === 'uploaded' ? 'Upload' : doc.agents?.name || 'Gerado'}
                          </Badge>
                        </div>
                        <p className="text-xs text-muted-foreground line-clamp-2">
                          {doc.content.substring(0, 100)}...
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </ScrollArea>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
