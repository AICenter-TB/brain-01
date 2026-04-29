import { useState, useEffect, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useSecureAuth } from "@/hooks/useSecureAuth";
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
import { MessageCircle, Send, Loader2, FileText, FileCheck, X, Upload, Trash2, ChevronLeft, ChevronRight, Image, Paperclip } from "lucide-react";
import { FormattedText } from "@/components/FormattedText";
import { AudioRecorder } from "@/components/AudioRecorder";
import { AILoadingOverlay } from "@/components/ui/ai-loading-overlay";
import { entityApi } from "@/lib/secureClient";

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
  file_url?: string;
  file_path?: string;
  file_type?: string;
  is_image?: boolean;
  original_id?: string;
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
  const [chatPhase, setChatPhase] = useState<'idle' | 'vectorizing' | 'thinking'>('idle');
  const [projectDocuments, setProjectDocuments] = useState<AgentDocument[]>([]);
  const [selectedDocuments, setSelectedDocuments] = useState<string[]>([]);
  // Always enabled - no UI controls
  const includeProjectVectorization = true;
  const useAgentPrompt = true;
  const useChatContext = true;
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [documentToDelete, setDocumentToDelete] = useState<AgentDocument | null>(null);
  const [isDocumentsSidebarOpen, setIsDocumentsSidebarOpen] = useState(true);
  const { userId } = useSecureAuth();
  const { toast } = useToast();
  const { generateDocument, isGenerating: isGeneratingDoc, phase: genPhase, statusMessage: genStatus } = useAgentDocumentGenerator();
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
      // Load generated documents via Entity API
      const { data: generatedDocs, error: generatedError } = await entityApi.documents.listAgentDocuments(projectId);

      if (generatedError) throw generatedError;
      
      // Load uploaded documents via Entity API (project_uploaded_documents)
      const { data: uploadedDocs, error: uploadedError } = await entityApi.documents.listUploadedDocuments(projectId);

      if (uploadedError) throw uploadedError;

      // Load project files via Entity API (project_files - from ProjectFilesManager)
      const { data: projectFilesData, error: projectFilesError } = await entityApi.projectFiles.list(projectId);

      if (projectFilesError) console.error('Error loading project files:', projectFilesError);

      // documents-api retorna { documents: [...] }
      const generatedArray: any[] = Array.isArray(generatedDocs)
        ? (generatedDocs as any[])
        : (((generatedDocs as any)?.documents as any[]) || []);

      const uploadedArray: any[] = Array.isArray(uploadedDocs)
        ? (uploadedDocs as any[])
        : (((uploadedDocs as any)?.documents as any[]) || []);

      const projectFilesArray: any[] = Array.isArray(projectFilesData)
        ? (projectFilesData as any[])
        : (((projectFilesData as any)?.files as any[]) || []);

      // Format generated documents (API returns "agent" singular, frontend expects "agents")
      const formattedGenerated = (generatedArray || []).map(doc => ({
        ...doc,
        agents: doc.agent || doc.agents || null
      }));

      // Format uploaded documents (project_uploaded_documents)
      const formattedUploaded = (uploadedArray || []).map(doc => ({
        id: doc.id,
        title: doc.title,
        content: doc.content || '',
        document_type: 'uploaded',
        created_at: doc.created_at,
        agent_id: '',
        agents: null
      }));

      // Format project files (project_files) - these include images and other files
      const formattedProjectFiles = (projectFilesArray || []).map(file => {
        const isImage = file.file_type?.startsWith('image/');
        return {
          id: `pf_${file.id}`, // prefix to avoid ID collision
          title: file.file_name || file.description || 'Unnamed file',
          content: isImage
            ? `[Image: ${file.file_name}]\nURL: ${file.file_url}`
            : (file.description || ''),
          document_type: 'project_file',
          created_at: file.created_at,
          agent_id: '',
          agents: null,
          file_url: file.file_url,
          file_path: file.file_path,
          file_type: file.file_type,
          is_image: isImage,
          original_id: file.id,
        };
      });
      
      // Combine all
      setProjectDocuments([...formattedGenerated, ...formattedUploaded, ...formattedProjectFiles]);
    } catch (error) {
      console.error('Error loading documents:', error);
    }
  };

  const loadChatHistory = async () => {
    try {
      const { data, error } = await entityApi.chatMessages.list(projectId, agent.id);

      if (error) throw error;

      const chatMessages: ChatMessage[] = ((data as any[]) || []).map(msg => ({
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
    if (!messageToSend.trim() || !userId) return;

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
      // Get selected documents content, including real Project File IDs for RAG ingestion.
      const selectedDocs = projectDocuments.filter(doc => selectedDocuments.includes(doc.id));
      const needsVectorization = selectedDocs.some(
        (doc) => doc.document_type === 'project_file' && !doc.is_image && doc.original_id
      );
      if (needsVectorization) {
        setChatPhase('vectorizing');
      } else {
        setChatPhase('thinking');
      }
      const selectedDocsContent = await Promise.all(selectedDocs.map(async (doc) => {
        const isProjectFile = doc.document_type === 'project_file';
        let resolvedDocumentId = doc.id;

        if (isProjectFile && !doc.is_image && doc.original_id) {
          const { data: vectorizedData, error: vectorizedError } = await entityApi.call('vectorize-uploaded-document', 'vectorizar', {
            project_file_id: doc.original_id,
          });

          if (vectorizedError) {
            console.error('Error vectorizing selected project file:', vectorizedError);
          } else {
            resolvedDocumentId = (vectorizedData as any)?.linked_document_id || (vectorizedData as any)?.document_id || resolvedDocumentId;
          }
        }

        return {
          id: resolvedDocumentId,
          project_file_id: isProjectFile ? doc.original_id : undefined,
          title: doc.title,
          content: doc.content,
          type: doc.document_type,
          agent_name: doc.agents?.name,
          file_type: doc.file_type,
          ...(doc.file_url ? { file_url: doc.file_url } : {}),
          ...(doc.file_path ? { file_path: doc.file_path } : {}),
          ...(doc.is_image ? { is_image: true, image_url: doc.file_url } : {}),
        };
      }));

      const chatHistory = messages.map(msg => ({
        role: msg.role,
        content: msg.content
      }));

      // Save user message via Entity API
      await entityApi.chatMessages.create({
        project_id: projectId,
        agent_id: agent.id,
        user_id: userId,
        role: 'user',
        content: userMessage.content,
        selected_documents: selectedDocuments
      });

      setChatPhase('thinking');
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
        
        // Save assistant message via Entity API
        await entityApi.chatMessages.create({
          project_id: projectId,
          agent_id: agent.id,
          user_id: userId,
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
      setChatPhase('idle');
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
      const { error } = await entityApi.chatMessages.delete(projectId, agent.id);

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
      // Check document type and delete from the correct API
      if (documentToDelete.document_type === 'uploaded') {
        const { error } = await entityApi.documents.deleteUploadedDocument(documentToDelete.id);
        if (error) throw error;
      } else {
        const { error } = await entityApi.documents.deleteAgentDocument(documentToDelete.id);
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
    <>
      <AILoadingOverlay
        isVisible={isGeneratingDoc || genPhase === 'done' || genPhase === 'error'}
        statusMessage={genStatus}
        progress={
          genPhase === 'generating' ? 'processing' :
          genPhase === 'uploading' ? 'processing' :
          genPhase === 'vectorizing' ? 'waiting' :
          genPhase === 'done' ? 'done' :
          genPhase === 'error' ? 'error' : 'processing'
        }
      />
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
                    <div className="bg-muted rounded-lg p-3 flex items-center gap-2">
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span className="text-sm text-muted-foreground">
                        {chatPhase === 'vectorizing'
                          ? 'Vectorizing documents, please wait a moment...'
                          : chatPhase === 'thinking'
                          ? 'Analyzing context and generating response...'
                          : 'Processing...'}
                      </span>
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
                        // Separate documents by type
                        const generatedDocs = projectDocuments.filter(doc => doc.document_type !== 'uploaded' && doc.document_type !== 'project_file');
                        const uploadedDocs = projectDocuments.filter(doc => doc.document_type === 'uploaded');
                        const projectFiles = projectDocuments.filter(doc => doc.document_type === 'project_file');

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
                        if (uploadedDocs.length > 0) allCategories.push('Uploaded Documents');
                        if (projectFiles.length > 0) allCategories.push('Project Files');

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
                                        className={`grid grid-cols-[auto_1fr_auto] gap-2 p-2.5 rounded-lg border transition-colors ${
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
                                        <div className="min-w-0 overflow-hidden cursor-pointer" onClick={() => toggleDocument(doc.id)}>
                                          <p className="text-xs font-medium truncate" title={doc.title}>
                                            {doc.title}
                                          </p>
                                          <p className="text-[10px] text-muted-foreground truncate mt-0.5">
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
                                        className={`grid grid-cols-[auto_1fr_auto] gap-2 p-2.5 rounded-lg border transition-colors ${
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
                                        <div className="min-w-0 overflow-hidden cursor-pointer" onClick={() => toggleDocument(doc.id)}>
                                          <p className="text-xs font-medium truncate" title={doc.title}>
                                            {doc.title}
                                          </p>
                                          <p className="text-[10px] text-muted-foreground truncate mt-0.5">
                                            PDF • {new Date(doc.created_at).toLocaleDateString()}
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

                            {/* Project Files Section (from ProjectFilesManager) */}
                            {projectFiles.length > 0 && (
                              <AccordionItem 
                                value="Project Files"
                                className="border rounded-lg"
                              >
                                <AccordionTrigger className="hover:no-underline px-3 py-2 text-xs">
                                  <div className="flex items-center gap-2">
                                    <Paperclip className="h-3 w-3" />
                                    <span className="font-medium">Project Files</span>
                                    <Badge variant="outline" className="text-[10px] px-1.5 py-0">
                                      {projectFiles.length}
                                    </Badge>
                                  </div>
                                </AccordionTrigger>
                                <AccordionContent className="px-2 pb-2">
                                  <div className="space-y-2">
                                    {projectFiles.map((doc: any) => (
                                      <div
                                        key={doc.id}
                                        className={`grid grid-cols-[auto_1fr] gap-2 p-2.5 rounded-lg border transition-colors ${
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
                                        <div className="min-w-0 overflow-hidden cursor-pointer" onClick={() => toggleDocument(doc.id)}>
                                          <div className="flex items-center gap-1.5">
                                            {doc.is_image ? (
                                              <Image className="h-3 w-3 text-primary shrink-0" />
                                            ) : (
                                              <FileText className="h-3 w-3 text-muted-foreground shrink-0" />
                                            )}
                                            <p className="text-xs font-medium truncate" title={doc.title}>
                                              {doc.title}
                                            </p>
                                          </div>
                                          <p className="text-[10px] text-muted-foreground truncate mt-0.5">
                                            {doc.is_image ? '🖼 Image' : doc.file_type?.split('/').pop()?.toUpperCase() || 'File'} • {new Date(doc.created_at).toLocaleDateString()}
                                          </p>
                                        </div>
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
    </>
  );
}
