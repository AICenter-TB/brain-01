import { useState, useEffect, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Checkbox } from "@/components/ui/checkbox";
import { MessageCircle, Send, Loader2, FileText, FileCheck } from "lucide-react";
import { Agent } from "@/hooks/useProjectDetails";
import { FormattedText } from "@/components/FormattedText";
import { AudioRecorder } from "@/components/AudioRecorder";

interface ChatMessage {
  id: string;
  content: string;
  role: 'user' | 'assistant';
  timestamp: Date;
}

interface AgentChatProps {
  agent: Agent;
  projectId: string;
  onNewResult?: () => void;
}

interface AgentDocument {
  id: string;
  title: string;
  content: string;
  document_type: string;
  created_at: string;
}

export function AgentChat({ agent, projectId, onNewResult }: AgentChatProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [newMessage, setNewMessage] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isGeneratingDocument, setIsGeneratingDocument] = useState(false);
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
      const { data, error } = await supabase
        .from('agent_documents')
        .select('*')
        .eq('project_id', projectId)
        .eq('agent_id', agent.id)
        .order('created_at', { ascending: false });

      if (error) throw error;
      setProjectDocuments(data || []);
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
    
    if (selectedDocuments.length === 0) {
      toast({
        title: "No documents selected",
        description: "Please select at least one document to chat with",
        variant: "destructive",
      });
      return;
    }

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
          type: doc.document_type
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
          save_as_document: false
        }
      });

      if (error) throw error;

      if (data?.content) {
        const assistantMessage: ChatMessage = {
          id: `assistant-${Date.now()}`,
          content: data.content,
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
          content: data.content,
          selected_documents: selectedDocuments
        });
        
        toast({
          title: "Response received",
          description: "The agent has responded to your message",
        });
      }
    } catch (error: any) {
      console.error('Error sending message:', error);
      toast({
        title: "Error",
        description: "Failed to send message. Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  const generateDocument = async (messageContent: string) => {
    if (isGeneratingDocument || !user) return;
    
    setIsGeneratingDocument(true);
    
    try {
      const selectedDocsContent = projectDocuments
        .filter(doc => selectedDocuments.includes(doc.id))
        .map(doc => ({
          title: doc.title,
          content: doc.content,
          type: doc.document_type
        }));

      const chatHistory = messages.map(msg => ({
        role: msg.role,
        content: msg.content
      }));

      const { data, error } = await supabase.functions.invoke('generate-agent-chat-response', {
        body: {
          agent_id: agent.id,
          project_id: projectId,
          user_message: `Generate a comprehensive document based on this conversation context: ${messageContent}`,
          document_context: selectedDocsContent,
          chat_history: chatHistory,
          save_as_document: true,
          selected_documents: selectedDocuments
        }
      });

      if (error) throw error;

      if (data?.document_id) {
        toast({
          title: "Document generated",
          description: "A new document has been created successfully",
        });
        
        if (onNewResult) {
          onNewResult();
        }
        
        await loadProjectDocuments();
      }
    } catch (error: any) {
      console.error('Error generating document:', error);
      toast({
        title: "Error",
        description: "Failed to generate document. Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsGeneratingDocument(false);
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
            Conversation with {agent.name}
            <Badge variant="secondary">{agent.category}</Badge>
          </DialogTitle>
        </DialogHeader>

        <div className="flex-1 flex gap-4 min-h-0 overflow-hidden">
          {/* Chat Area */}
          <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
            <ScrollArea className="flex-1 p-4 border rounded-lg">
              <div className="space-y-4">
                {messages.length === 0 ? (
                  <div className="text-center text-muted-foreground py-8">
                    <MessageCircle className="h-12 w-12 mx-auto mb-4 opacity-50" />
                    <p>Start a conversation with {agent.name}</p>
                    <p className="text-sm">The agent has access to selected project documents to answer your questions.</p>
                  </div>
                ) : (
                  messages.map((message) => (
                    <div key={message.id}>
                      <div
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
                      {message.role === 'assistant' && (
                        <div className="flex justify-start mt-2 ml-2">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => generateDocument(message.content)}
                            disabled={isGeneratingDocument}
                            className="text-xs"
                          >
                            <FileCheck className="h-3 w-3 mr-1" />
                            {isGeneratingDocument ? "Generating..." : "Generate Document"}
                          </Button>
                        </div>
                      )}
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

            {/* Message Input */}
            <div className="flex gap-2 mt-4">
              <Input
                placeholder="Type your message or use the microphone..."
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
                disabled={isLoading || !newMessage.trim() || selectedDocuments.length === 0}
              >
                {isLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
              </Button>
            </div>
          </div>

          {/* Sidebar */}
          <div className="w-80 space-y-4 overflow-hidden flex flex-col">
            {/* Project Documents */}
            <Card className="flex-1 overflow-hidden">
              <CardHeader className="pb-3">
                <CardTitle className="text-sm">Available Documents</CardTitle>
                {selectedDocuments.length === 0 && (
                  <p className="text-xs text-yellow-600 dark:text-yellow-500 mt-2 p-2 bg-yellow-50 dark:bg-yellow-950/20 rounded">
                    Select at least one document to start chatting
                  </p>
                )}
              </CardHeader>
              <CardContent className="overflow-hidden">
                <ScrollArea className="h-full">
                  <div className="space-y-2 pr-4">
                    {projectDocuments.length > 0 ? (
                      projectDocuments.map((doc) => (
                        <div
                          key={doc.id}
                          className="p-3 border rounded-lg text-xs hover:bg-muted/50 transition-colors cursor-pointer"
                          onClick={() => toggleDocument(doc.id)}
                        >
                          <div className="flex items-start gap-2">
                            <Checkbox 
                              checked={selectedDocuments.includes(doc.id)}
                              onCheckedChange={() => toggleDocument(doc.id)}
                              onClick={(e) => e.stopPropagation()}
                            />
                            <div className="flex-1 min-w-0">
                              <div className="font-medium text-sm mb-1 line-clamp-2">{doc.title}</div>
                              <div className="text-muted-foreground">
                                {new Date(doc.created_at).toLocaleDateString()}
                              </div>
                            </div>
                          </div>
                        </div>
                      ))
                    ) : (
                      <div className="text-center py-8">
                        <FileText className="h-8 w-8 mx-auto mb-2 opacity-50" />
                        <p className="text-sm text-muted-foreground">
                          No documents found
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