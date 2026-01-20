import { useState, useEffect, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import { useAgentDocumentGenerator } from "@/hooks/useAgentDocumentGenerator";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Checkbox } from "@/components/ui/checkbox";
import { MessageCircle, Send, Loader2, FileText, FileCheck, X, Upload, Trash2, ChevronLeft, ChevronRight } from "lucide-react";
import { FormattedText } from "@/components/FormattedText";
import { AudioRecorder } from "@/components/AudioRecorder";
import { entityApi, isSecureModeEnabled } from "@/lib/secureClient";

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
  const [projectDocuments, setProjectDocuments] = useState<AgentDocument[]>([]);
  const [selectedDocuments, setSelectedDocuments] = useState<string[]>([]);
  // Always enabled - no UI controls
  const includeProjectVectorization = true;
  const useAgentPrompt = true;
  const useChatContext = true;
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [documentToDelete, setDocumentToDelete] = useState<AgentDocument | null>(null);
  const [isDocumentsSidebarOpen, setIsDocumentsSidebarOpen] = useState(true);
  const { user } = useAuth();
  const { toast } = useToast();
  const { generateDocument, isGenerating: isGeneratingDoc } = useAgentDocumentGenerator();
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
        agents: doc.agents || null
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

  const handleSendMessage = async (messageOverride?: string) => {
    const messageToSend = messageOverride || newMessage;
    if (!messageToSend.trim() || !user) return;

    const userMessage: ChatMessage = {
      id: `temp-${Date.now()}`,
      content: messageToSend,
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
          include_project_vectorization: includeProjectVectorization,
          use_agent_prompt: useAgentPrompt,
          use_chat_context: useChatContext,
          save_as_document: false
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

        toast({
          title: "Response received",
          description: "The agent responded to your message",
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

  const toggleDocument = (docId: string) => {
    setSelectedDocuments(prev => 
      prev.includes(docId) 
        ? prev.filter(id => id !== docId)
        : [...prev, docId]
    );
  };

  const handleDeleteChat = async () => {
    try {
      const { error } = await supabase
        .from('agent_chat_messages')
        .delete()
        .eq('project_id', projectId)
        .eq('agent_id', agent.id);

      if (error) throw error;

      setMessages([]);
      setShowDeleteDialog(false);
      toast({
        title: "Chat deleted",
        description: "All messages have been removed successfully",
      });
    } catch (error) {
      console.error('Error deleting chat:', error);
      toast({
        title: "Error",
        description: "Failed to delete chat. Please try again.",
        variant: "destructive",
      });
    }
  };

  const handleDeleteDocument = async () => {
    if (!documentToDelete) return;

    try {
      // Check document type and delete from the correct table
      if (documentToDelete.document_type === 'uploaded') {
        const { error } = await supabase
          .from('project_uploaded_documents')
          .delete()
          .eq('id', documentToDelete.id);

        if (error) throw error;
      } else {
        const { error } = await supabase
          .from('agent_documents')
          .delete()
          .eq('id', documentToDelete.id);

        if (error) throw error;
      }

      // Remove from selected documents if it was selected
      setSelectedDocuments(prev => prev.filter(id => id !== documentToDelete.id));
      
      // Reload documents list
      await loadProjectDocuments();
      
      setDocumentToDelete(null);
      toast({
        title: "Document deleted",
        description: "The document has been removed successfully",
      });
    } catch (error) {
      console.error('Error deleting document:', error);
      toast({
        title: "Error",
        description: "Failed to delete document. Please try again.",
        variant: "destructive",
      });
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent 
        className="max-w-[1500px] h-[90vh] w-[95vw] flex flex-col overflow-hidden p-0"
      >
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
            <div className="flex gap-1 shrink-0">
              {messages.length > 0 && (
                <Button 
                  variant="ghost" 
                  size="icon" 
                  onClick={() => setShowDeleteDialog(true)}
                  className="text-destructive hover:text-destructive"
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              )}
              <Button variant="ghost" size="icon" onClick={onClose}>
                <X className="h-4 w-4" />
              </Button>
            </div>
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
                    <p className="font-medium mb-2">Start a conversation with {agent.name}</p>
                    <p className="text-sm">The agent has access to the project's vectorized data and the documents you select.</p>
                  </div>
                ) : (
                  messages.map((message, index) => {
                    // Detecta se a mensagem do assistente pede confirmação
                    const needsConfirmation = message.role === 'assistant' && 
                      index === messages.length - 1 && // Apenas última mensagem
                      /posso prosseguir|pode prosseguir|deseja continuar|quer que eu continue|devo continuar|devo prosseguir|posso continuar|confirma|confirmar|gostaria que eu|quer que eu|deseja que eu|\?$/i.test(message.content);

                    return (
                      <div key={message.id}>
                        <div className={`flex ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                         <div className="flex flex-col gap-2 max-w-[80%] w-full min-w-0">
                            <div className={`rounded-lg px-4 py-2 overflow-hidden ${
                              message.role === 'user'
                                ? 'bg-primary text-primary-foreground'
                                : 'bg-muted'
                            }`}>
                              {message.role === 'assistant' ? (
                                <div className="overflow-x-auto overflow-y-hidden break-words [&>*]:break-words [&_pre]:overflow-x-auto [&_pre]:max-w-full [&_code]:break-all [&_p]:break-words [&_li]:break-words">
                                  <FormattedText text={message.content} />
                                </div>
                              ) : (
                                <p className="text-sm break-words">{message.content}</p>
                              )}
                              <p className="text-xs opacity-70 mt-1">
                                {message.timestamp.toLocaleTimeString()}
                              </p>
                            </div>
                            {message.role === 'assistant' && (
                              <div className="flex flex-wrap gap-2">
                                {needsConfirmation && (
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    className="self-start gap-2 text-xs h-7 border-primary/50 text-primary hover:bg-primary hover:text-primary-foreground"
                                    disabled={isLoading}
                                    onClick={() => handleSendMessage("Sim, pode prosseguir.")}
                                  >
                                    Prossiga
                                  </Button>
                                )}
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  className="self-start gap-2 text-xs h-7"
                                  disabled={isGeneratingDoc}
                                  onClick={async () => {
                                    const result = await generateDocument(
                                      message.content,
                                      agent.name,
                                      projectId,
                                      agent.id,
                                      message.id
                                    );
                                    if (result.success) {
                                      await loadProjectDocuments();
                                      onNewResult?.();
                                    }
                                  }}
                                >
                                  {isGeneratingDoc ? (
                                    <Loader2 className="h-3 w-3 animate-spin" />
                                  ) : (
                                    <FileCheck className="h-3 w-3" />
                                  )}
                                  Generate Document
                                </Button>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })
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
            <div className="space-y-3 mt-4">
              <div className="flex gap-2">
                <Textarea
                  placeholder="Type your message or use the microphone..."
                  value={newMessage}
                  onChange={(e) => setNewMessage(e.target.value)}
                  onKeyPress={(e) => e.key === 'Enter' && !e.shiftKey && handleSendMessage()}
                  disabled={isLoading}
                  className="flex-1 min-h-[80px] resize-none"
                />
                <AudioRecorder 
                  onTranscription={(text) => setNewMessage(prev => prev + (prev ? ' ' : '') + text)}
                />
                <Button 
                  onClick={() => handleSendMessage()} 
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

          {/* Documents Sidebar - Collapsible Horizontal */}
          {projectDocuments.length > 0 && (
            <div 
              className={`flex-shrink-0 flex flex-col border rounded-lg transition-all duration-300 overflow-hidden ${
                isDocumentsSidebarOpen ? 'w-80' : 'w-12'
              }`}
            >
              {/* Header with Toggle Button */}
              <div className="flex items-center justify-between p-2 bg-muted/50 border-b">
                {isDocumentsSidebarOpen ? (
                  <>
                    <div className="flex items-center gap-2">
                      <FileText className="h-4 w-4" />
                      <span className="text-sm font-semibold">Available Documents ({projectDocuments.length})</span>
                    </div>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-6 w-6"
                      onClick={() => setIsDocumentsSidebarOpen(false)}
                    >
                      <ChevronRight className="h-4 w-4" />
                    </Button>
                  </>
                ) : (
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-6 w-6 mx-auto"
                    onClick={() => setIsDocumentsSidebarOpen(true)}
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </Button>
                )}
              </div>

              {/* Content - Only visible when open */}
              {isDocumentsSidebarOpen && (
                <div className="flex-1 flex flex-col overflow-hidden p-2">
                  <p className="text-xs text-muted-foreground mb-3">
                    Select documents for the agent to consider
                  </p>
                  <ScrollArea className="flex-1">
                    <div className="space-y-2 pr-2">
                      {(() => {
                        // Separate generated documents by agent and uploaded documents
                        const generatedDocs = projectDocuments.filter(doc => doc.document_type !== 'uploaded');
                        const uploadedDocs = projectDocuments.filter(doc => doc.document_type === 'uploaded');

                        // Group generated documents by agent (only agents with documents)
                        const documentsByAgent = generatedDocs.reduce((acc: any, doc) => {
                          const agentName = doc.agents?.name;
                          if (agentName) {
                            if (!acc[agentName]) {
                              acc[agentName] = [];
                            }
                            acc[agentName].push(doc);
                          }
                          return acc;
                        }, {});

                        const allCategories = [...Object.keys(documentsByAgent)];
                        if (uploadedDocs.length > 0) {
                          allCategories.push('Uploaded Documents');
                        }

                        return (
                          <Accordion type="multiple" defaultValue={allCategories} className="space-y-2">
                            {/* Agent Documents */}
                            {Object.entries(documentsByAgent).map(([agentName, docs]: [string, any]) => (
                              <AccordionItem 
                                key={agentName} 
                                value={agentName}
                                className="border rounded-lg"
                              >
                                <AccordionTrigger className="hover:no-underline px-3 py-2 text-xs">
                                  <div className="flex items-center gap-2">
                                    <FileText className="h-3 w-3" />
                                    <span className="font-medium">{agentName}</span>
                                    <Badge variant="outline" className="text-[10px] px-1.5 py-0">
                                      {docs.length}
                                    </Badge>
                                  </div>
                                </AccordionTrigger>
                                <AccordionContent className="px-2 pb-2">
                                  <div className="space-y-2">
                                    {docs.map((doc: any) => (
                                      <div
                                        key={doc.id}
                                        className={`flex items-start gap-2 p-2.5 rounded-lg border transition-colors ${
                                          selectedDocuments.includes(doc.id)
                                            ? 'bg-primary/10 border-primary'
                                            : 'hover:bg-muted'
                                        }`}
                                      >
                                        <Checkbox 
                                          checked={selectedDocuments.includes(doc.id)}
                                          className="mt-0.5 shrink-0"
                                          onClick={() => toggleDocument(doc.id)}
                                        />
                                        <div className="flex-1 min-w-0 cursor-pointer" onClick={() => toggleDocument(doc.id)}>
                                          <div className="flex items-start justify-between gap-2 mb-1">
                                            <p className="text-xs font-medium line-clamp-2 flex-1">
                                              {doc.title}
                                            </p>
                                            <Badge 
                                              variant="secondary"
                                              className="text-[10px] px-1.5 py-0 shrink-0"
                                            >
                                              Generated
                                            </Badge>
                                          </div>
                                          <p className="text-[10px] text-muted-foreground line-clamp-2 break-words">
                                            {doc.content.substring(0, 100)}...
                                          </p>
                                          <p className="text-[9px] text-muted-foreground mt-1">
                                            {new Date(doc.created_at).toLocaleDateString()}
                                          </p>
                                        </div>
                                        <Button
                                          variant="ghost"
                                          size="icon"
                                          className="h-6 w-6 shrink-0 text-destructive hover:text-destructive"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            setDocumentToDelete(doc);
                                          }}
                                        >
                                          <Trash2 className="h-3 w-3" />
                                        </Button>
                                      </div>
                                    ))}
                                  </div>
                                </AccordionContent>
                              </AccordionItem>
                            ))}

                            {/* Uploaded Documents Section */}
                            {uploadedDocs.length > 0 && (
                              <AccordionItem 
                                value="Uploaded Documents"
                                className="border rounded-lg"
                              >
                                <AccordionTrigger className="hover:no-underline px-3 py-2 text-xs">
                                  <div className="flex items-center gap-2">
                                    <Upload className="h-3 w-3" />
                                    <span className="font-medium">Uploaded Documents</span>
                                    <Badge variant="outline" className="text-[10px] px-1.5 py-0">
                                      {uploadedDocs.length}
                                    </Badge>
                                  </div>
                                </AccordionTrigger>
                                <AccordionContent className="px-2 pb-2">
                                  <div className="space-y-2">
                                    {uploadedDocs.map((doc: any) => (
                                      <div
                                        key={doc.id}
                                        className={`flex items-start gap-2 p-2.5 rounded-lg border transition-colors ${
                                          selectedDocuments.includes(doc.id)
                                            ? 'bg-primary/10 border-primary'
                                            : 'hover:bg-muted'
                                        }`}
                                      >
                                        <Checkbox 
                                          checked={selectedDocuments.includes(doc.id)}
                                          className="mt-0.5 shrink-0"
                                          onClick={() => toggleDocument(doc.id)}
                                        />
                                        <div className="flex-1 min-w-0 cursor-pointer" onClick={() => toggleDocument(doc.id)}>
                                          <div className="flex items-start justify-between gap-2 mb-1">
                                            <p className="text-xs font-medium line-clamp-2 flex-1">
                                              {doc.title}
                                            </p>
                                            <Badge 
                                              variant="default"
                                              className="text-[10px] px-1.5 py-0 shrink-0"
                                            >
                                              Uploaded
                                            </Badge>
                                          </div>
                                          <p className="text-[10px] text-muted-foreground line-clamp-2 break-words">
                                            {doc.content.substring(0, 100)}...
                                          </p>
                                          <p className="text-[9px] text-muted-foreground mt-1">
                                            {new Date(doc.created_at).toLocaleDateString()}
                                          </p>
                                        </div>
                                        <Button
                                          variant="ghost"
                                          size="icon"
                                          className="h-6 w-6 shrink-0 text-destructive hover:text-destructive"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            setDocumentToDelete(doc);
                                          }}
                                        >
                                          <Trash2 className="h-3 w-3" />
                                        </Button>
                                      </div>
                                    ))}
                                  </div>
                                </AccordionContent>
                              </AccordionItem>
                            )}
                          </Accordion>
                        );
                      })()}
                    </div>
                  </ScrollArea>
                </div>
              )}

              {/* Icon indicator when collapsed */}
              {!isDocumentsSidebarOpen && (
                <div className="flex-1 flex items-center justify-center">
                  <FileText className="h-5 w-5 text-muted-foreground rotate-0" />
                </div>
              )}
            </div>
          )}
        </div>
      </DialogContent>

      <AlertDialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete chat history?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete all messages in this conversation. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDeleteChat} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={!!documentToDelete} onOpenChange={() => setDocumentToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete document?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete "{documentToDelete?.title}". This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDeleteDocument} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Dialog>
  );
}
