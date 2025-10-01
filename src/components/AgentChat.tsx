import { useState, useEffect, useRef } from "react";
import { useParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { MessageCircle, Send, Loader2, FileText, X } from "lucide-react";
import { Agent } from "@/hooks/useProjectDetails";
import { FormattedText } from "@/components/FormattedText";
import { AudioRecorder } from "@/components/AudioRecorder";

interface ChatMessage {
  id: string;
  content: string;
  role: 'user' | 'assistant';
  timestamp: Date;
  response_id?: string;
}

interface AgentChatProps {
  agent: Agent;
  projectId: string;
  onNewResult?: () => void;
}

export function AgentChat({ agent, projectId, onNewResult }: AgentChatProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [newMessage, setNewMessage] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [projectDocuments, setProjectDocuments] = useState<any[]>([]);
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
      const { data, error } = await supabase
        .from('documents')
        .select('*')
        .eq('project_id', projectId)
        .order('created_at', { ascending: false });

      if (error) throw error;
      setProjectDocuments(data || []);
    } catch (error) {
      console.error('Erro ao carregar documentos:', error);
    }
  };

  const loadChatHistory = async () => {
    try {
      const { data, error } = await supabase
        .from('agent_documents')
        .select('*')
        .eq('project_id', projectId)
        .eq('agent_id', agent.id)
        .in('document_type', ['chat', 'response'])
        .order('created_at', { ascending: true });

      if (error) throw error;

      // Converter documents para formato de chat
      const chatMessages: ChatMessage[] = [];
      data?.forEach(doc => {
        const metadata = doc.metadata as any;
        if (metadata?.user_message) {
          chatMessages.push({
            id: `user-${doc.id}`,
            content: metadata.user_message,
            role: 'user',
            timestamp: new Date(doc.created_at)
          });
        }
        chatMessages.push({
          id: `assistant-${doc.id}`,
          content: doc.content,
          role: 'assistant',
          timestamp: new Date(doc.created_at),
          response_id: doc.id
        });
      });

      setMessages(chatMessages);
    } catch (error) {
      console.error('Erro ao carregar histórico:', error);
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
      // Preparar contexto dos documentos
      const documentsContext = projectDocuments.map(doc => 
        `[${doc.document_type}] ${doc.content.substring(0, 1000)}`
      ).join('\n\n');

      // Criar uma nova resposta do agente usando o contexto dos documentos
      const { data, error } = await supabase.functions.invoke('generate-agent-chat-response', {
    body: {
      agent_id: agent.id,
      project_id: projectId,
      user_message: newMessage,
      documents_context: documentsContext,
      chat_history: messages.slice(-10),
      save_document: true // Add flag to save as document
    }
      });

      if (error) throw error;

      const assistantMessage: ChatMessage = {
        id: `assistant-${data.document_id}`,
        content: data.response_content,
        role: 'assistant',
        timestamp: new Date(),
        response_id: data.document_id
      };

      setMessages(prev => [...prev, assistantMessage]);
      
      if (onNewResult) {
        onNewResult();
      }

      toast({
        title: "Resposta gerada",
        description: "O agente gerou uma nova resposta baseada no contexto do projeto.",
      });

    } catch (error: any) {
      console.error('Erro ao enviar mensagem:', error);
      toast({
        title: "Erro",
        description: error.message || "Erro ao gerar resposta do agente",
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  const generateNewResult = async () => {
    if (!user) return;

    setIsGenerating(true);
    try {
      const documentsContext = projectDocuments.map(doc => 
        `[${doc.document_type}] ${doc.content}`
      ).join('\n\n');

      const { data, error } = await supabase.functions.invoke('generate-agent-chat-response', {
        body: {
          agent_id: agent.id,
          project_id: projectId,
          user_message: "Gere um novo resultado baseado nos documentos do projeto",
          documents_context: documentsContext,
          generate_result: true,
          save_document: true // Add flag to save as document
        }
      });

      if (error) throw error;

      const newResultMessage: ChatMessage = {
        id: `result-${data.document_id}`,
        content: data.response_content,
        role: 'assistant',
        timestamp: new Date(),
        response_id: data.document_id
      };

      setMessages(prev => [...prev, newResultMessage]);
      
      if (onNewResult) {
        onNewResult();
      }

      toast({
        title: "Novo resultado gerado",
        description: "O agente gerou um novo resultado baseado nos documentos do projeto.",
      });

    } catch (error: any) {
      console.error('Erro ao gerar resultado:', error);
      toast({
        title: "Erro",
        description: error.message || "Erro ao gerar novo resultado",
        variant: "destructive",
      });
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          <MessageCircle className="h-4 w-4 mr-2" />
          Chat
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-4xl h-[85vh] flex flex-col overflow-hidden">
        <DialogHeader className="pb-4">
          <DialogTitle className="flex items-center gap-3">
            <div className="w-8 h-8 bg-primary rounded-full flex items-center justify-center text-white text-sm font-semibold overflow-hidden">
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
            Conversa com {agent.name}
            <Badge variant="secondary">{agent.category}</Badge>
          </DialogTitle>
        </DialogHeader>

        <div className="flex-1 flex gap-4 min-h-0 overflow-hidden">
          {/* Chat Area */}
          <div className="flex-1 flex flex-col min-h-0 overflow-hidden"
            style={{ maxHeight: 'calc(100vh - 200px)' }}
          >
            <ScrollArea className="flex-1 p-4 border rounded-lg"
              style={{ maxHeight: 'calc(100vh - 300px)' }}
            >
              <div className="space-y-4">
                {messages.length === 0 ? (
                  <div className="text-center text-muted-foreground py-8">
                    <MessageCircle className="h-12 w-12 mx-auto mb-4 opacity-50" />
                    <p>Inicie uma conversa com o agente {agent.name}</p>
                    <p className="text-sm">O agente tem acesso aos documentos do projeto para responder suas perguntas.</p>
                  </div>
                ) : (
                  messages.map((message) => (
                    <div
                      key={message.id}
                      className={`flex ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}
                    >
                      <div
                        className={`max-w-[80%] rounded-lg px-4 py-2 ${
                          message.role === 'user'
                            ? 'bg-primary text-primary-foreground'
                            : 'bg-muted text-muted-foreground'
                         }`}
                       >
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
                  ))
                )}
                <div ref={messagesEndRef} />
              </div>
            </ScrollArea>

            {/* Message Input */}
            <div className="flex gap-2 mt-4 pb-4">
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
              <Button onClick={handleSendMessage} disabled={isLoading || !newMessage.trim()}>
                {isLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
              </Button>
            </div>
          </div>

          {/* Sidebar */}
          <div className="w-80 space-y-4 overflow-hidden flex flex-col"
            style={{ maxHeight: 'calc(100vh - 200px)' }}
          >
            {/* Quick Actions */}
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm">Ações Rápidas</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                <Button 
                  onClick={generateNewResult} 
                  disabled={isGenerating}
                  className="w-full text-sm"
                  variant="outline"
                >
                  {isGenerating ? (
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  ) : (
                    <FileText className="h-4 w-4 mr-2" />
                  )}
                  Gerar Novo Resultado
                </Button>
              </CardContent>
            </Card>

            {/* Project Documents */}
            <Card className="flex-1 overflow-hidden">
              <CardHeader className="pb-3">
                <CardTitle className="text-sm">Documentos Disponíveis</CardTitle>
              </CardHeader>
              <CardContent className="overflow-hidden">
                <ScrollArea className="h-full">
                  <div className="space-y-2 pr-4">
                    {projectDocuments.length > 0 ? (
                      projectDocuments.map((doc) => (
                        <div key={doc.id} className="p-3 border rounded-lg text-xs hover:bg-muted/50 transition-colors">
                          <div className="font-medium text-sm mb-1">{doc.document_type}</div>
                          <div className="text-muted-foreground line-clamp-3">
                            {doc.content.substring(0, 120)}...
                          </div>
                        </div>
                      ))
                    ) : (
                      <div className="text-center py-8">
                        <FileText className="h-8 w-8 mx-auto mb-2 opacity-50" />
                        <p className="text-sm text-muted-foreground">
                          Nenhum documento encontrado
                        </p>
                      </div>
                    )}
                  </div>
                </ScrollArea>
              </CardContent>
            </Card>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}