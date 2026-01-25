import React, { useState, useEffect } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { FileText, MessageSquare, Calendar, Users, CheckCircle, Clock, Loader2, Pencil, Download, ExternalLink, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { FormattedText } from "@/components/FormattedText";
import { format } from "date-fns";

// Helper to use FormattedText with 'text' prop

interface StageDetailsModalProps {
  open: boolean;
  onClose: () => void;
  stage: {
    id: string;
    nome: string;
    descricao?: string;
    inicio: string;
    fim_previsto: string;
    status?: string;
    responsavel_email?: string;
    agentes_ia?: string[];
  } | null;
  projectId: string;
}

interface Document {
  id: string;
  title: string;
  content: string;
  status: string;
  created_at: string;
  agent: {
    name: string;
    category: string;
  };
}

interface ChatMessage {
  id: string;
  content: string;
  role: string;
  created_at: string;
  agent: {
    name: string;
  };
}

export function StageDetailsModal({ open, onClose, stage, projectId }: StageDetailsModalProps) {
  const [documents, setDocuments] = useState<Document[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (open && stage) {
      fetchStageData();
    }
  }, [open, stage]);

  const fetchStageData = async () => {
    if (!stage) return;
    
    setIsLoading(true);
    try {
      // Fetch all documents for this project (documents are linked by project_id and agent_id)
      const { data: docs } = await supabase
        .from('agent_documents')
        .select('id, title, content, status, created_at, agent_id')
        .eq('project_id', projectId)
        .order('created_at', { ascending: false });

      if (docs && docs.length > 0) {
        // Get unique agent IDs from documents
        const agentIds = [...new Set(docs.map(d => d.agent_id))];
        
        // Fetch agent details
        const { data: agents } = await supabase
          .from('agents')
          .select('id, name, category')
          .in('id', agentIds);

        // Map agent info to documents
        const docsWithAgents = docs.map(doc => ({
          ...doc,
          agent: agents?.find(a => a.id === doc.agent_id) || { name: 'Unknown', category: 'Unknown' }
        }));

        setDocuments(docsWithAgents);
      } else {
        setDocuments([]);
      }

      // Fetch all chat messages for this project
      const { data: messages } = await supabase
        .from('agent_chat_messages')
        .select('id, content, role, created_at, agent_id')
        .eq('project_id', projectId)
        .order('created_at', { ascending: true });

      if (messages && messages.length > 0) {
        // Get unique agent IDs from messages
        const msgAgentIds = [...new Set(messages.map(m => m.agent_id))];
        
        // Fetch agent details
        const { data: msgAgents } = await supabase
          .from('agents')
          .select('id, name')
          .in('id', msgAgentIds);

        // Map agent info to messages
        const messagesWithAgents = messages.map(msg => ({
          ...msg,
          agent: msgAgents?.find(a => a.id === msg.agent_id) || { name: 'Unknown' }
        }));

        setChatMessages(messagesWithAgents);
      } else {
        setChatMessages([]);
      }
    } catch (error) {
      console.error('Error fetching stage data:', error);
    } finally {
      setIsLoading(false);
    }
  };

  if (!stage) return null;

  const startDate = new Date(stage.inicio);
  const endDate = new Date(stage.fim_previsto);
  const now = new Date();
  
  let status: 'completed' | 'in_progress' | 'pending' = 'pending';
  if (stage.status === 'completed') {
    status = 'completed';
  } else if (stage.status === 'pending') {
    status = 'pending';
  } else if (endDate < now) {
    status = 'completed';
  } else if (startDate <= now && now <= endDate) {
    status = 'in_progress';
  }

  const statusColors = {
    completed: "text-green-600 bg-green-50 border-green-200",
    in_progress: "text-blue-600 bg-blue-50 border-blue-200",
    pending: "text-gray-600 bg-gray-50 border-gray-200"
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-6xl h-[85vh] flex flex-col overflow-hidden">
        <DialogHeader className="flex-shrink-0">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className={`w-10 h-10 rounded-full border-2 flex items-center justify-center ${status === 'completed' ? 'bg-green-500 border-green-500 text-white' : status === 'in_progress' ? 'bg-blue-500 border-blue-500 text-white' : 'bg-background border-muted-foreground text-muted-foreground'}`}>
                {status === 'completed' ? <CheckCircle className="h-5 w-5" /> : <Clock className="h-5 w-5" />}
              </div>
              <div>
                <DialogTitle className="text-xl">{stage.nome}</DialogTitle>
                <div className="flex items-center gap-2 mt-1">
                  <Badge variant="outline" className={statusColors[status]}>
                    {status === 'completed' ? 'Completed' : status === 'in_progress' ? 'In Progress' : 'Pending'}
                  </Badge>
                  {stage.agentes_ia && stage.agentes_ia.length > 0 && (
                    <Badge variant="secondary" className="text-xs">
                      {stage.agentes_ia[0]}
                    </Badge>
                  )}
                </div>
              </div>
            </div>
          </div>
        </DialogHeader>

        <div className="flex flex-col flex-1 min-h-0 overflow-hidden">
          {/* Stage Info */}
          <div className="flex flex-wrap gap-4 text-sm text-muted-foreground border-b pb-4 flex-shrink-0">
            <div className="flex items-center gap-1">
              <Calendar className="h-4 w-4" />
              {startDate.toLocaleDateString()} - {endDate.toLocaleDateString()}
            </div>
            {stage.responsavel_email && (
              <div className="flex items-center gap-1">
                <Users className="h-4 w-4" />
                {stage.responsavel_email}
              </div>
            )}
          </div>

          {stage.descricao && (
            <p className="text-sm text-muted-foreground flex-shrink-0 py-2">{stage.descricao}</p>
          )}

          {/* Content Tabs */}
          <Tabs defaultValue="documents" className="flex-1 flex flex-col min-h-0 overflow-hidden mt-2">
            <TabsList className="grid w-full grid-cols-2 flex-shrink-0">
              <TabsTrigger value="documents" className="flex items-center gap-2">
                <FileText className="h-4 w-4" />
                Documents ({documents.length})
              </TabsTrigger>
              <TabsTrigger value="chat" className="flex items-center gap-2">
                <MessageSquare className="h-4 w-4" />
                Conversations ({chatMessages.length})
              </TabsTrigger>
            </TabsList>

            {isLoading ? (
              <div className="flex items-center justify-center py-12">
                <Loader2 className="h-8 w-8 animate-spin text-primary" />
              </div>
            ) : (
              <>
                <TabsContent value="documents" className="flex-1 min-h-0 overflow-hidden mt-4">
                  {documents.length > 0 ? (
                    <ScrollArea className="h-full">
                      <div className="space-y-4 pr-4">
                        {documents.map((doc) => (
                          <div key={doc.id} className="border rounded-lg p-4 bg-background hover:bg-muted/50 transition-colors">
                            {/* Header: Icon, Title, Description preview */}
                            <div className="flex items-start gap-3">
                              <div className="flex-shrink-0 w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
                                <FileText className="h-5 w-5 text-primary" />
                              </div>
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <h4 className="font-medium text-sm truncate">{doc.title}</h4>
                                  <Badge variant="outline" className="text-xs flex-shrink-0">
                                    {doc.agent.name}
                                  </Badge>
                                  <Badge 
                                    variant={doc.status === 'approved' ? 'default' : 'secondary'}
                                    className="text-xs flex-shrink-0"
                                  >
                                    {doc.status}
                                  </Badge>
                                </div>
                                <p className="text-xs text-muted-foreground mt-1 line-clamp-2">
                                  {doc.content.substring(0, 150).replace(/[#*_`]/g, '')}...
                                </p>
                                <p className="text-xs text-muted-foreground mt-1">
                                  {format(new Date(doc.created_at), 'dd/MM/yyyy HH:mm')}
                                </p>
                              </div>
                            </div>
                            
                            {/* Actions */}
                            <div className="flex items-center gap-1 mt-3 pt-3 border-t relative z-10">
                              <button 
                                type="button"
                                className="p-2 rounded-md hover:bg-muted text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                                title="Edit"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  console.log('Edit document:', doc.id);
                                }}
                              >
                                <Pencil className="h-4 w-4" />
                              </button>
                              <button 
                                type="button"
                                className="p-2 rounded-md hover:bg-muted text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                                title="Download"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  const blob = new Blob([doc.content], { type: 'text/markdown' });
                                  const url = URL.createObjectURL(blob);
                                  const a = document.createElement('a');
                                  a.href = url;
                                  a.download = `${doc.title}.md`;
                                  a.click();
                                  URL.revokeObjectURL(url);
                                }}
                              >
                                <Download className="h-4 w-4" />
                              </button>
                              <button 
                                type="button"
                                className="p-2 rounded-md hover:bg-muted text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                                title="Open in new tab"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  window.open(`/documents/${doc.id}`, '_blank');
                                }}
                              >
                                <ExternalLink className="h-4 w-4" />
                              </button>
                              <button 
                                type="button"
                                className="p-2 rounded-md hover:bg-destructive/10 text-muted-foreground hover:text-destructive transition-colors cursor-pointer"
                                title="Delete"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  console.log('Delete document:', doc.id);
                                }}
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </ScrollArea>
                  ) : (
                    <div className="text-center py-12 text-muted-foreground">
                      <FileText className="h-12 w-12 mx-auto mb-4 opacity-50" />
                      <p>No documents generated for this stage yet.</p>
                    </div>
                  )}
                </TabsContent>

                <TabsContent value="chat" className="flex-1 min-h-0 overflow-hidden mt-4">
                  {chatMessages.length > 0 ? (
                    <ScrollArea className="h-full">
                      <div className="space-y-3 pr-4">
                        {chatMessages.map((msg) => (
                          <div 
                            key={msg.id} 
                            className={`p-3 rounded-lg ${
                              msg.role === 'user' 
                                ? 'bg-primary text-primary-foreground ml-8' 
                                : 'bg-muted mr-8'
                            }`}
                          >
                            <div className="flex items-center justify-between mb-1">
                              <span className="text-xs font-medium">
                                {msg.role === 'user' ? 'You' : msg.agent.name}
                              </span>
                              <span className="text-xs opacity-70">
                                {format(new Date(msg.created_at), 'dd/MM/yyyy HH:mm')}
                              </span>
                            </div>
                            <div className="text-sm">
                              {msg.role === 'assistant' ? (
                                <FormattedText text={msg.content} />
                              ) : (
                                msg.content
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </ScrollArea>
                  ) : (
                    <div className="text-center py-12 text-muted-foreground">
                      <MessageSquare className="h-12 w-12 mx-auto mb-4 opacity-50" />
                      <p>No conversations recorded for this stage yet.</p>
                    </div>
                  )}
                </TabsContent>
              </>
            )}
          </Tabs>
        </div>
      </DialogContent>
    </Dialog>
  );
}
