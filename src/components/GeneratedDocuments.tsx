import { useState, useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { secureClient, entityApi } from '@/lib/secureClient';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { FileText, Download, ExternalLink, Pencil, Trash2, MessageCircle } from 'lucide-react';
import { format } from 'date-fns';
import { PDFGenerator } from '@/lib/utils/pdfGenerator';
import { DocumentEditModal } from './DocumentEditModal';
import { AgentProjectChat } from './AgentProjectChat';
import { toast } from '@/hooks/use-toast';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';

interface AgentDocument {
  id: string;
  title: string;
  content: string;
  document_type: string;
  file_url?: string;
  created_at: string;
  agent_id: string;
  agents?: {
    name: string;
    category: string;
    color?: string;
  };
}

interface GeneratedDocumentsProps {
  projectId: string;
}

export function GeneratedDocuments({ projectId }: GeneratedDocumentsProps) {
  const queryClient = useQueryClient();
  const [editingDocument, setEditingDocument] = useState<AgentDocument | null>(null);
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [documentToDelete, setDocumentToDelete] = useState<AgentDocument | null>(null);
  const [chatAgent, setChatAgent] = useState<{ id: string; name: string; description: string; category: string; icon: string; color: string } | null>(null);
  const [chatOpen, setChatOpen] = useState(false);

  const { data: projectData } = useQuery({
    queryKey: ['project-info', projectId],
    queryFn: async () => {
      const { data, error } = await secureClient
        .from('projects')
        .select('nome, cliente')
        .eq('id', projectId)
        .single()
        .execute();
      
      if (error) throw error;
      return data;
    },
  });

  const { data: documents = [], isLoading: loading } = useQuery({
    queryKey: ['agent-documents', projectId],
    queryFn: async () => {
      const { data: documentsData, error: docsError } = await secureClient
        .from('agent_documents')
        .select('*')
        .eq('project_id', projectId)
        .order('created_at', { ascending: false })
        .execute();

      if (docsError) throw docsError;

      const { data: uploadedDocsData, error: uploadedError } = await secureClient
        .from('project_uploaded_documents')
        .select('*')
        .eq('project_id', projectId)
        .order('created_at', { ascending: false })
        .execute();

      if (uploadedError) throw uploadedError;

      const agentIds = [...new Set(documentsData?.map(doc => doc.agent_id).filter(Boolean) || [])];
      
      let agentsData: any[] = [];
      if (agentIds.length > 0) {
        const { data: fetchedAgents } = await secureClient
          .from('agents')
          .select('id, name, category, color')
          .in('id', agentIds)
          .execute();
        agentsData = fetchedAgents || [];
      }

      const generatedDocs = (documentsData || []).map(doc => ({
        ...doc,
        agents: agentsData?.find(agent => agent.id === doc.agent_id) || {
          name: 'Unknown Agent',
          category: 'Unknown',
          color: '#6366f1'
        }
      }));

      const uploadedDocs = (uploadedDocsData || []).map(doc => ({
        id: doc.id,
        title: doc.title,
        content: doc.content || 'Arquivo vetorizado - conteúdo extraído',
        document_type: 'uploaded',
        created_at: doc.created_at,
        agent_id: 'uploaded',
        project_id: doc.project_id,
        file_path: doc.file_path,
        metadata: doc.metadata,
        agents: {
          name: 'Upload',
          category: 'Documento',
          color: '#10b981'
        }
      }));

      return [...generatedDocs, ...uploadedDocs];
    },
    refetchOnMount: true,
    refetchOnWindowFocus: true,
    staleTime: 0,
  });

  useEffect(() => {
    const channel = supabase
      .channel('documents_changes')
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'agent_documents',
          filter: `project_id=eq.${projectId}`
        },
        () => {
          queryClient.invalidateQueries({ queryKey: ['agent-documents', projectId] });
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'project_uploaded_documents',
          filter: `project_id=eq.${projectId}`
        },
        () => {
          queryClient.invalidateQueries({ queryKey: ['agent-documents', projectId] });
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [projectId, queryClient]);

  const groupedDocuments = documents.reduce((acc, doc) => {
    const agentId = doc.agent_id;
    if (!acc[agentId]) {
      acc[agentId] = [];
    }
    acc[agentId].push(doc);
    return acc;
  }, {} as Record<string, AgentDocument[]>);

  const handleViewDocument = async (document: AgentDocument) => {
    try {
      const pdfGenerator = new PDFGenerator();
      pdfGenerator.generate({
        title: document.title,
        agentName: document.agents?.name || 'Unknown',
        date: formatDate(document.created_at),
        content: document.content,
        projectName: projectData?.nome,
        clientName: projectData?.cliente || undefined
      });
      
      const pdfBlob = pdfGenerator.getBlob();
      const pdfUrl = URL.createObjectURL(pdfBlob);
      window.open(pdfUrl, '_blank');
      
      setTimeout(() => URL.revokeObjectURL(pdfUrl), 1000);
    } catch (error) {
      console.error('Error viewing PDF:', error);
    }
  };

  const handleDownload = async (document: AgentDocument) => {
    try {
      const pdfGenerator = new PDFGenerator();
      pdfGenerator.generate({
        title: document.title,
        agentName: document.agents?.name || 'Unknown',
        date: formatDate(document.created_at),
        content: document.content,
        projectName: projectData?.nome,
        clientName: projectData?.cliente || undefined
      });
      
      const sanitizedTitle = document.title.replace(/[^a-z0-9]/gi, '-').toLowerCase();
      const timestamp = format(new Date(), 'yyyy-MM-dd');
      const filename = `${sanitizedTitle}-${timestamp}.pdf`;
      
      pdfGenerator.save(filename);
    } catch (error) {
      console.error('Error generating PDF:', error);
    }
  };

  const handleEdit = (document: AgentDocument) => {
    setEditingDocument(document);
    setEditModalOpen(true);
  };

  const handleChat = (document: AgentDocument) => {
    const agent = document.agents;
    setChatAgent({
      id: document.agent_id,
      name: agent?.name || 'Agent',
      description: '',
      category: agent?.category || '',
      icon: 'brain',
      color: agent?.color || '#6366f1',
    });
    setChatOpen(true);
  };

  const handleDeleteClick = (document: AgentDocument) => {
    setDocumentToDelete(document);
    setDeleteDialogOpen(true);
  };

  const handleDeleteConfirm = async () => {
    if (!documentToDelete) return;

    try {
      // Use entityApi for secure deletion
      const { error } = await entityApi.documents.deleteAgentDocument(documentToDelete.id);

      if (error) throw new Error(error.message);

      toast({
        title: "Document deleted",
        description: "The document has been deleted successfully.",
      });
      
      queryClient.invalidateQueries({ queryKey: ['agent-documents', projectId] });
    } catch (error) {
      console.error('Error deleting document:', error);
      toast({
        title: "Error",
        description: "Failed to delete document. Please try again.",
        variant: "destructive",
      });
    } finally {
      setDeleteDialogOpen(false);
      setDocumentToDelete(null);
    }
  };

  const formatDate = (dateString: string) => {
    return format(new Date(dateString), "MMM dd, yyyy 'at' HH:mm");
  };

  const generatedDocuments = documents.filter(doc => doc.document_type !== 'uploaded');

  if (loading) {
    return (
      <Card className="w-full">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FileText className="h-5 w-5 shrink-0" />
            <span>Generated Documents</span>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-muted-foreground">Loading documents...</p>
        </CardContent>
      </Card>
    );
  }

  if (documents.length === 0) {
    return (
      <Card className="w-full">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FileText className="h-5 w-5 shrink-0" />
            <span>Generated Documents</span>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-muted-foreground">
            No documents generated yet. Agents will create documents when performing analyses.
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="w-full">
      <Card className="w-full">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FileText className="h-5 w-5 shrink-0" />
            <span>Generated Documents ({generatedDocuments.length})</span>
          </CardTitle>
        </CardHeader>
        <CardContent className="p-4">
          {generatedDocuments.length === 0 ? (
            <p className="text-muted-foreground">
              No documents generated yet. Agents will create documents when performing analyses.
            </p>
          ) : (
            <div className="space-y-6">
              {(Object.entries(groupedDocuments) as [string, AgentDocument[]][])
                .filter(([_, docs]) => docs.some(d => d.document_type !== 'uploaded'))
                .map(([agentId, agentDocs]) => {
                  const agent = agentDocs[0]?.agents;
                  if (!agent) return null;
                  const filteredDocs = agentDocs.filter(d => d.document_type !== 'uploaded');
                  if (filteredDocs.length === 0) return null;

                  return (
                    <div key={agentId} className="space-y-3">
                      {/* Agent Header */}
                      <div className="flex flex-wrap items-center gap-2">
                        <div 
                          className="w-3 h-3 rounded-full shrink-0"
                          style={{ backgroundColor: agent.color || '#6366f1' }}
                        />
                        <span className="font-medium text-sm">{agent.name}</span>
                        <Badge variant="secondary" className="shrink-0 text-xs">{agent.category}</Badge>
                        <Badge variant="outline" className="shrink-0 text-xs">{filteredDocs.length} docs</Badge>
                      </div>
                      
                      {/* Documents List */}
                      <div className="space-y-2 pl-0 md:pl-5">
                        {filteredDocs.map((doc) => (
                          <DocumentItem
                            key={doc.id}
                            doc={doc}
                            onView={() => handleViewDocument(doc)}
                            onEdit={() => handleEdit(doc)}
                            onDownload={() => handleDownload(doc)}
                            onDelete={() => handleDeleteClick(doc)}
                            onChat={() => handleChat(doc)}
                            formatDate={formatDate}
                          />
                        ))}
                      </div>
                    </div>
                  );
                })}
            </div>
          )}
        </CardContent>
      </Card>

      <DocumentEditModal
        open={editModalOpen}
        onOpenChange={setEditModalOpen}
        document={editingDocument}
        onSave={() => queryClient.invalidateQueries({ queryKey: ['agent-documents', projectId] })}
      />

      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Document</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete "{documentToDelete?.title}"? This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDeleteConfirm} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {chatAgent && (
        <AgentProjectChat
          agent={chatAgent}
          projectId={projectId}
          isOpen={chatOpen}
          onClose={() => {
            setChatOpen(false);
            setChatAgent(null);
          }}
        />
      )}
    </div>
  );
}

// Componente separado para cada item de documento - estrutura limpa
interface DocumentItemProps {
  doc: AgentDocument;
  onView: () => void;
  onEdit: () => void;
  onDownload: () => void;
  onDelete: () => void;
  onChat: () => void;
  formatDate: (date: string) => string;
}

function DocumentItem({ doc, onView, onEdit, onDownload, onDelete, onChat, formatDate }: DocumentItemProps) {
  return (
    <div
      className="p-3 border rounded-lg hover:bg-muted/50 transition-colors cursor-pointer group"
      onClick={onView}
    >
      {/* Linha 1: Ícone + Info */}
      <div className="flex items-start gap-3">
        {/* Ícone fixo */}
        <div className="w-8 h-8 bg-primary/10 rounded-lg flex items-center justify-center shrink-0">
          <FileText className="h-4 w-4 text-primary" />
        </div>
        
        {/* Conteúdo flexível */}
        <div className="flex-1 min-w-0">
          {/* Título + Badge */}
          <div className="flex items-center gap-2">
            <h5 className="font-medium text-sm truncate group-hover:text-primary transition-colors">
              {doc.title}
            </h5>
            <Badge variant="outline" className="text-xs shrink-0 hidden sm:inline-flex">
              {doc.document_type}
            </Badge>
          </div>
          
          {/* Descrição */}
          <p className="text-xs text-muted-foreground mt-0.5 line-clamp-1">
            {doc.content.substring(0, 100)}...
          </p>
        </div>
      </div>
      
      {/* Linha 2: Data + Ações */}
      <div className="flex items-center justify-between mt-2 pt-2 border-t border-border/50">
        <span className="text-xs text-muted-foreground">
          {formatDate(doc.created_at)}
        </span>
        
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7"
            onClick={(e) => {
              e.stopPropagation();
              onEdit();
            }}
            title="Edit document"
          >
            <Pencil className="h-3.5 w-3.5" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7"
            onClick={(e) => {
              e.stopPropagation();
              onDownload();
            }}
            title="Download PDF"
          >
            <Download className="h-3.5 w-3.5" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7"
            onClick={(e) => {
              e.stopPropagation();
              onView();
            }}
            title="Open in new tab"
          >
            <ExternalLink className="h-3.5 w-3.5" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7 text-primary hover:text-primary"
            onClick={(e) => {
              e.stopPropagation();
              onChat();
            }}
            title="Chat with agent"
          >
            <MessageCircle className="h-3.5 w-3.5" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7 text-destructive hover:text-destructive"
            onClick={(e) => {
              e.stopPropagation();
              onDelete();
            }}
            title="Delete document"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>
    </div>
  );
}
