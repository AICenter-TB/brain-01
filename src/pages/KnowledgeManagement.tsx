/**
 * KnowledgeManagement - Página de gestão de conhecimento com agentes IA
 * 
 * SEGURANÇA: Migrado para arquitetura Keyless usando entityApi e secureClient.
 * Não expõe chaves do Supabase no frontend.
 */

import React, { useState, useEffect, useRef, useCallback } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { 
  ChevronRight, 
  FileText, 
  Send, 
  Mic, 
  MicOff,
  Download,
  Bot,
  FolderOpen,
  FileOutput,
  Loader2,
  Paperclip
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { Textarea } from "@/components/ui/textarea";
import { FormattedText } from "@/components/FormattedText";
import { PageBreadcrumb } from "@/components/PageBreadcrumb";
import { entityApi } from "@/lib/secureClient";
import jsPDF from "jspdf";
import { useSystemPermissions } from "@/hooks/useSystemPermissions";
import { toast as sonnerToast } from "sonner";

interface Agent {
  id: string;
  name: string;
  description: string | null;
  category: string;
  status: string;
  icon: string | null;
  color: string | null;
}

interface AgentDocument {
  id: string;
  title: string;
  content: string;
  agent_id: string;
  project_id: string;
  status: string | null;
  created_at: string;
  metadata: any;
}

export default function KnowledgeManagement() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { canAccessBackoffice, loading: permLoading } = useSystemPermissions();

  // Guard: redirect if no backoffice permission
  useEffect(() => {
    if (!permLoading && !canAccessBackoffice) {
      sonnerToast.error("Access denied. Contact your administrator.");
      navigate("/", { replace: true });
    }
  }, [permLoading, canAccessBackoffice, navigate]);
  const [selectedAgent, setSelectedAgent] = useState<Agent | null>(null);
  const [chatMessage, setChatMessage] = useState("");
  const [chatHistory, setChatHistory] = useState<{ role: 'user' | 'assistant'; content: string }[]>([]);
  const [isSending, setIsSending] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [agentsOpen, setAgentsOpen] = useState(true);
  
  // Audio recording states
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [mediaRecorder, setMediaRecorder] = useState<MediaRecorder | null>(null);
  const audioChunksRef = React.useRef<Blob[]>([]);
  
  // Ref for auto-scroll
  const chatEndRef = useRef<HTMLDivElement>(null);
  
  // File upload state
  const [uploadedFile, setUploadedFile] = useState<{name: string; content: string} | null>(null);
  const [isProcessingFile, setIsProcessingFile] = useState(false);

  // Fetch agents via entityApi (arquitetura segura)
  const { data: agents, isLoading: loadingAgents } = useQuery({
    queryKey: ['knowledge-agents'],
    queryFn: async () => {
      const response = await entityApi.call('agents-api', 'listar', {
        filters: { status: 'available' },
        orderBy: 'name'
      });
      if (response.error) throw new Error(response.error);
      // Garantir que retorne um array
      const rawData = response.data;
      if (Array.isArray(rawData)) {
        return rawData as Agent[];
      }
      if (rawData && Array.isArray(rawData.data)) {
        return rawData.data as Agent[];
      }
      return [] as Agent[];
    }
  });

  // Fetch agent documents via entityApi
  const { data: agentDocuments, isLoading: loadingDocuments, refetch: refetchDocuments } = useQuery({
    queryKey: ['knowledge-agent-documents-no-project'],
    queryFn: async () => {
      const response = await entityApi.call('documents-api', 'listar', {
        filters: { project_id: null },
        limit: 50
      });
      if (response.error) throw new Error(response.error);
      // Garantir que retorne um array - a API pode retornar { documents: [] } ou array direto
      const rawData = response.data;
      if (Array.isArray(rawData)) {
        return rawData as AgentDocument[];
      }
      if (rawData && Array.isArray(rawData.documents)) {
        return rawData.documents as AgentDocument[];
      }
      if (rawData && Array.isArray(rawData.data)) {
        return rawData.data as AgentDocument[];
      }
      return [] as AgentDocument[];
    }
  });

  // Select first agent by default
  useEffect(() => {
    if (agents && agents.length > 0 && !selectedAgent) {
      setSelectedAgent(agents[0]);
    }
  }, [agents, selectedAgent]);

  // Auto-scroll to bottom when chat history changes
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [chatHistory, isSending]);

  const handleSendMessage = async () => {
    if (!chatMessage.trim() || !selectedAgent) return;

    const userMessage = chatMessage.trim();
    setChatMessage("");
    setChatHistory(prev => [...prev, { role: 'user', content: userMessage }]);
    setIsSending(true);

    try {
      // Use entityApi para chamar a Edge Function de chat (arquitetura segura)
      const response = await entityApi.call('generate-agent-chat-response', 'gerar', {
        agent_id: selectedAgent.id,
        project_id: '00000000-0000-0000-0000-000000000000',
        user_message: userMessage,
        chat_history: chatHistory.slice(-10),
        include_project_vectorization: false,
        use_agent_prompt: true,
        use_chat_context: true
      });

      if (response.error) throw new Error(response.error);

      setChatHistory(prev => [...prev, { 
        role: 'assistant', 
        content: response.data?.response_content || 'I apologize, but I was unable to generate a response. Please try again.'
      }]);
    } catch (error) {
      console.error('Chat error:', error);
      setChatHistory(prev => [...prev, { 
        role: 'assistant', 
        content: 'I apologize, but there was an error processing your request. Please try again.'
      }]);
      toast({
        title: "Error",
        description: "Failed to get response from agent",
        variant: "destructive",
      });
    } finally {
      setIsSending(false);
    }
  };

  // Audio Recording Functions
  const startRecording = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          sampleRate: 16000,
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
        }
      });

      const recorder = new MediaRecorder(stream, {
        mimeType: 'audio/webm'
      });

      audioChunksRef.current = [];
      setMediaRecorder(recorder);

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      recorder.onstop = async () => {
        const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        await transcribeAudio(audioBlob);
        stream.getTracks().forEach(track => track.stop());
      };

      recorder.start(250);
      setIsRecording(true);

    } catch (error) {
      console.error('Error starting recording:', error);
      toast({
        title: "Error",
        description: "Could not access microphone. Please check permissions.",
        variant: "destructive",
      });
    }
  }, [toast]);

  const stopRecording = useCallback(() => {
    if (mediaRecorder && isRecording) {
      mediaRecorder.stop();
      setIsRecording(false);
      setIsTranscribing(true);
    }
  }, [mediaRecorder, isRecording]);

  const transcribeAudio = async (audioBlob: Blob) => {
    try {
      const reader = new FileReader();
      reader.onload = async () => {
        const base64Audio = (reader.result as string).split(',')[1];

        const { data, error } = await supabase.functions.invoke('transcribe-audio', {
          body: { audio: base64Audio }
        });

        if (error) throw error;

        if (data.text && data.text.trim()) {
          setChatMessage(prev => prev ? `${prev} ${data.text}` : data.text);
        }

        setIsTranscribing(false);
      };

      reader.onerror = () => {
        throw new Error('Error processing audio');
      };

      reader.readAsDataURL(audioBlob);

    } catch (error: any) {
      console.error('Error transcribing audio:', error);
      toast({
        title: "Transcription error",
        description: error.message || "Error transcribing audio",
        variant: "destructive",
      });
      setIsTranscribing(false);
    }
  };

  const handleToggleRecording = () => {
    if (isRecording) {
      stopRecording();
    } else {
      startRecording();
    }
  };

  // File Upload Handler
  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setIsProcessingFile(true);
    
    try {
      // Read text-based files directly
      if (file.type.includes('text') || file.name.endsWith('.txt') || file.name.endsWith('.md')) {
        const text = await file.text();
        setUploadedFile({ name: file.name, content: text });
        toast({
          title: "File uploaded",
          description: `${file.name} ready to use in chat`,
        });
      } else if (file.type === 'application/json') {
        const text = await file.text();
        setUploadedFile({ name: file.name, content: text });
        toast({
          title: "File uploaded",
          description: `${file.name} ready to use in chat`,
        });
      } else {
        // For other files (PDF, DOCX, etc.), notify user
        toast({
          title: "File selected",
          description: `${file.name} - Full support for this file type coming soon. For now, use .txt or .md files.`,
        });
      }
    } catch (error) {
      console.error('Error reading file:', error);
      toast({
        title: "Error",
        description: "Error reading file",
        variant: "destructive",
      });
    } finally {
      setIsProcessingFile(false);
      event.target.value = '';
    }
  };

  // Updated send message to include file content
  const handleSendWithContext = async () => {
    if (!chatMessage.trim() && !uploadedFile) return;
    if (!selectedAgent) return;

    let messageToSend = chatMessage.trim();
    
    // If there's a file, prepend its content as context
    if (uploadedFile) {
      messageToSend = `[File context "${uploadedFile.name}":\n${uploadedFile.content.substring(0, 5000)}${uploadedFile.content.length > 5000 ? '...(truncated)' : ''}]\n\n${messageToSend || 'Analyze the document above.'}`;
      setUploadedFile(null);
    }

    setChatMessage("");
    setChatHistory(prev => [...prev, { role: 'user', content: chatMessage.trim() || 'Analyze the document' }]);
    setIsSending(true);

    try {
      const response = await entityApi.call('generate-agent-chat-response', 'gerar', {
        agent_id: selectedAgent.id,
        project_id: '00000000-0000-0000-0000-000000000000',
        user_message: messageToSend,
        chat_history: chatHistory.slice(-10),
        include_project_vectorization: false,
        use_agent_prompt: true,
        use_chat_context: true
      });

      if (response.error) throw new Error(response.error);

      setChatHistory(prev => [...prev, { 
        role: 'assistant', 
        content: response.data?.response_content || 'Unable to generate a response. Please try again.'
      }]);
    } catch (error) {
      console.error('Chat error:', error);
      setChatHistory(prev => [...prev, { 
        role: 'assistant', 
        content: 'An error occurred while processing your request. Please try again.'
      }]);
      toast({
        title: "Error",
        description: "Failed to get response from agent",
        variant: "destructive",
      });
    } finally {
      setIsSending(false);
    }
  };

  const exportToPDF = (doc: AgentDocument) => {
    try {
      const pdf = new jsPDF();
      const pageWidth = pdf.internal.pageSize.getWidth();
      const margin = 20;
      const maxWidth = pageWidth - 2 * margin;
      let yPosition = margin;

      pdf.setFontSize(18);
      pdf.setFont("helvetica", "bold");
      const titleLines = pdf.splitTextToSize(doc.title, maxWidth);
      pdf.text(titleLines, margin, yPosition);
      yPosition += titleLines.length * 10 + 10;

      pdf.setFontSize(10);
      pdf.setFont("helvetica", "normal");
      pdf.text(`Created: ${new Date(doc.created_at).toLocaleDateString()}`, margin, yPosition);
      yPosition += 7;
      pdf.text(`Status: ${doc.status || 'pending'}`, margin, yPosition);
      yPosition += 15;

      pdf.setFontSize(11);
      const contentLines = pdf.splitTextToSize(doc.content, maxWidth);
      contentLines.forEach((line: string) => {
        if (yPosition > pdf.internal.pageSize.getHeight() - margin) {
          pdf.addPage();
          yPosition = margin;
        }
        pdf.text(line, margin, yPosition);
        yPosition += 7;
      });

      pdf.save(`${doc.title.replace(/[^a-z0-9]/gi, '_').toLowerCase()}.pdf`);
      
      toast({
        title: "PDF Exported",
        description: "Document exported successfully",
      });
    } catch (error) {
      toast({
        title: "Export Failed",
        description: "Error exporting document",
        variant: "destructive",
      });
    }
  };

  const handleGenerateDocument = async () => {
    if (!selectedAgent || chatHistory.length === 0) {
      toast({
        title: "Cannot generate document",
        description: "Please have a conversation with the agent first.",
        variant: "destructive",
      });
      return;
    }

    setIsGenerating(true);
    try {
      // Combine chat history into document content
      const documentContent = chatHistory
        .map(msg => `${msg.role === 'user' ? 'User' : 'Agent'}: ${msg.content}`)
        .join('\n\n');

      const documentTitle = `${selectedAgent.name} - Document ${new Date().toLocaleDateString()}`;

      // Use entityApi para criar documento (arquitetura segura)
      // document_type DEVE ser 'agent' para usar a tabela agent_documents
      const response = await entityApi.call('documents-api', 'criar', {
        document_type: 'agent',
        agent_id: selectedAgent.id,
        project_id: '00000000-0000-0000-0000-000000000000',
        title: documentTitle,
        content: documentContent,
        status: 'generated',
        metadata: { source: 'chat_export' },
      });

      if (response.error) throw new Error(response.error);

      toast({
        title: "Document generated",
        description: "Your document has been saved successfully.",
      });

      refetchDocuments();
    } catch (error) {
      console.error('Generate document error:', error);
      toast({
        title: "Error",
        description: "Failed to generate document",
        variant: "destructive",
      });
    } finally {
      setIsGenerating(false);
    }
  };

  const filteredDocsByAgent = agentDocuments?.filter(doc => 
    !selectedAgent || doc.agent_id === selectedAgent.id
  ) || [];

  return (
    <div className="min-h-full bg-background flex">
      {/* Left Sidebar */}
      <aside className="w-72 border-r border-border bg-card/50 flex flex-col">
        <ScrollArea className="flex-1 p-4">
          {/* All Agents */}
          <Collapsible open={agentsOpen} onOpenChange={setAgentsOpen}>
            <CollapsibleTrigger className="flex items-center gap-2 w-full text-left mb-2 font-medium text-foreground">
              <ChevronRight className={`h-4 w-4 transition-transform ${agentsOpen ? 'rotate-90' : ''}`} />
              All Agents
            </CollapsibleTrigger>
            <CollapsibleContent className="space-y-1 ml-2">
              {loadingAgents ? (
                <>
                  {[1, 2, 3, 4, 5].map(i => (
                    <Skeleton key={i} className="h-8 w-full" />
                  ))}
                </>
              ) : (
                agents?.map(agent => (
                  <button
                    key={agent.id}
                    onClick={() => {
                      setSelectedAgent(agent);
                      setChatHistory([]);
                    }}
                    className={`w-full text-left px-3 py-2 rounded-md text-sm transition-colors ${
                      selectedAgent?.id === agent.id 
                        ? 'bg-primary text-primary-foreground' 
                        : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                    }`}
                  >
                    {agent.name}
                  </button>
                ))
              )}
            </CollapsibleContent>
          </Collapsible>
        </ScrollArea>
      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col">
        {/* Header */}
        <header className="border-b border-border p-4">
          <PageBreadcrumb items={[{ label: "AgentsBRAIN" }]} />
        </header>

        <div className="flex-1 p-6 overflow-auto">
          {/* Title Section */}
          <div className="mb-8">
            <h1 className="text-4xl font-bold text-foreground mb-2">AgentsBRAIN</h1>
            <p className="text-muted-foreground">
              Search for information, analyze documents, and connect to platform projects quickly and accurately.
            </p>
          </div>

          {/* Chat Area with Agent Header */}
          <Card className="border-border flex flex-col h-[500px] overflow-hidden mb-8">
            {/* Agent Header - Above Chat */}
            <div className="border-b border-border p-4 bg-card/50">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-lg bg-primary/10 shrink-0">
                  <Bot className="h-6 w-6 text-primary" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="font-semibold text-foreground truncate">
                      {selectedAgent?.name || 'Select an Agent'}
                    </h3>
                    <Badge variant="outline" className="bg-green-500/10 text-green-600 border-green-500/20 shrink-0">
                      Active
                    </Badge>
                  </div>
                  <p className="text-sm text-muted-foreground line-clamp-1">
                    {selectedAgent?.description || 'Select an agent from the sidebar to start chatting.'}
                  </p>
                </div>
              </div>
            </div>

            <CardContent className="flex-1 flex flex-col p-4 min-h-0">
              {/* Chat Messages */}
              <ScrollArea className="flex-1 pr-4 mb-4 min-h-0">
                {chatHistory.length === 0 ? (
                  <div className="flex items-center justify-center h-full text-muted-foreground">
                    <p>Start a conversation with the agent...</p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {chatHistory.map((msg, idx) => (
                      <div
                        key={idx}
                        className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                      >
                        <div
                          className={`max-w-[80%] rounded-lg px-4 py-2 overflow-hidden ${
                            msg.role === 'user'
                              ? 'bg-primary text-primary-foreground'
                              : 'bg-muted text-foreground'
                          }`}
                        >
                          {msg.role === 'assistant' ? (
                            <div className="overflow-hidden break-words min-w-0">
                              <FormattedText text={msg.content} />
                            </div>
                          ) : (
                            <p className="text-sm whitespace-pre-wrap break-words">{msg.content}</p>
                          )}
                        </div>
                      </div>
                    ))}
                    {isSending && (
                      <div className="flex justify-start">
                        <div className="bg-muted rounded-lg px-4 py-2">
                          <div className="flex gap-1">
                            <span className="w-2 h-2 bg-muted-foreground rounded-full animate-bounce" />
                            <span className="w-2 h-2 bg-muted-foreground rounded-full animate-bounce delay-100" />
                            <span className="w-2 h-2 bg-muted-foreground rounded-full animate-bounce delay-200" />
                          </div>
                        </div>
                      </div>
                    )}
                    <div ref={chatEndRef} />
                  </div>
                )}
              </ScrollArea>

              {/* Uploaded File Indicator */}
              {uploadedFile && (
                <div className="flex items-center gap-2 p-2 bg-primary/10 rounded-lg border border-primary/20">
                  <Paperclip className="h-4 w-4 text-primary" />
                  <span className="text-sm text-foreground flex-1 truncate">{uploadedFile.name}</span>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-6 px-2 text-xs"
                    onClick={() => setUploadedFile(null)}
                  >
                    Remove
                  </Button>
                </div>
              )}

              {/* Input Area */}
              <div className="flex gap-2 items-end">
                <Textarea
                  placeholder={uploadedFile ? "Add a question about the document..." : "Chat with Agent"}
                  value={chatMessage}
                  onChange={(e) => setChatMessage(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      handleSendWithContext();
                    }
                  }}
                  className="flex-1 resize-none min-h-[44px] max-h-[120px]"
                  rows={1}
                />
                <input
                  type="file"
                  id="file-upload"
                  className="hidden"
                  accept=".txt,.md,.json,.csv"
                  onChange={handleFileUpload}
                />
                <Button 
                  variant="outline" 
                  size="icon" 
                  className="text-primary border-primary/30 hover:bg-primary/10"
                  onClick={() => document.getElementById('file-upload')?.click()}
                  disabled={isProcessingFile}
                  title="Upload Document"
                >
                  {isProcessingFile ? (
                    <Loader2 className="h-5 w-5 animate-spin" />
                  ) : (
                    <FileOutput className="h-5 w-5" />
                  )}
                </Button>
                <Button 
                  variant={isRecording ? "destructive" : "ghost"}
                  size="icon" 
                  className={isRecording ? "" : "text-muted-foreground hover:text-primary"}
                  onClick={handleToggleRecording}
                  disabled={isTranscribing}
                  title={isRecording ? "Stop Recording" : "Record Audio"}
                >
                  {isTranscribing ? (
                    <Loader2 className="h-5 w-5 animate-spin" />
                  ) : isRecording ? (
                    <MicOff className="h-5 w-5" />
                  ) : (
                    <Mic className="h-5 w-5" />
                  )}
                </Button>
                <Button 
                  size="icon" 
                  onClick={handleSendWithContext}
                  disabled={(!chatMessage.trim() && !uploadedFile) || isSending}
                  className="bg-primary hover:bg-primary/90"
                >
                  <Send className="h-5 w-5" />
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* Documents Section */}
          <div>
            <h2 className="text-2xl font-bold text-foreground mb-4 flex items-center gap-2">
              <FolderOpen className="h-6 w-6" />
              Documents
            </h2>

            {loadingDocuments ? (
              <div className="space-y-4">
                {[1, 2, 3].map(i => (
                  <Skeleton key={i} className="h-40 w-full" />
                ))}
              </div>
            ) : filteredDocsByAgent.length > 0 ? (
              <div className="space-y-4">
                {filteredDocsByAgent.map(doc => {
                  const agent = agents?.find(a => a.id === doc.agent_id);
                  return (
                    <Card key={doc.id} className="border-border">
                      <CardHeader>
                        <div className="flex items-start justify-between">
                          <div className="flex items-start gap-3">
                            <FileText className="h-5 w-5 text-primary mt-1" />
                            <div>
                              <CardTitle className="text-lg">{doc.title}</CardTitle>
                              <p className="text-sm text-muted-foreground">
                                Project ID: {doc.project_id?.slice(0, 8)}... • 
                                Created: {new Date(doc.created_at).toLocaleDateString()} • 
                                Status: {doc.status || 'pending'}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <Badge variant="outline">pdf</Badge>
                            {agent && (
                              <Badge className="bg-primary/10 text-primary border-primary/20">
                                {agent.name.split(' ').slice(-1)[0]}
                              </Badge>
                            )}
                            <Button 
                              variant="ghost" 
                              size="icon"
                              onClick={() => exportToPDF(doc)}
                            >
                              <Download className="h-4 w-4" />
                            </Button>
                          </div>
                        </div>
                      </CardHeader>
                      <CardContent>
                        <p className="text-sm text-muted-foreground line-clamp-3">
                          {doc.content}
                        </p>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            ) : (
              <Card className="border-border">
                <CardContent className="flex flex-col items-center justify-center py-12">
                  <FileText className="h-12 w-12 text-muted-foreground mb-4" />
                  <p className="text-muted-foreground">No documents generated yet</p>
                  <p className="text-sm text-muted-foreground">
                    Start a conversation with an agent to generate documents
                  </p>
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
