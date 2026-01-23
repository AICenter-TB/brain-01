import { useState, useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { secureClient } from '@/lib/secureClient';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { FileText, Download, ExternalLink, Pencil, Trash2 } from 'lucide-react';
import { format } from 'date-fns';
import { PDFGenerator } from '@/lib/utils/pdfGenerator';
import { DocumentEditModal } from './DocumentEditModal';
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

  const handleDeleteClick = (document: AgentDocument) => {
    setDocumentToDelete(document);
    setDeleteDialogOpen(true);
  };

  const handleDeleteConfirm = async () => {
    if (!documentToDelete) return;

    try {
      const { error } = await supabase
        .from('agent_documents')
        .delete()
        .eq('id', documentToDelete.id);

      if (error) throw error;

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

  if (loading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FileText className="h-5 w-5" />
            Generated Documents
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
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FileText className="h-5 w-5" />
            Generated Documents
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

  const generatedDocuments = documents.filter(doc => doc.document_type !== 'uploaded');

  return (
    <div className="space-y-4 w-full min-w-0 overflow-hidden">
      <Card className="w-full max-w-full overflow-hidden">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FileText className="h-5 w-5" />
            Generated Documents ({generatedDocuments.length})
          </CardTitle>
        </CardHeader>
        <CardContent className="w-full min-w-0 overflow-hidden">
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
                    <div key={agentId} className="space-y-3 w-full min-w-0 overflow-hidden">
                      <div className="flex items-center gap-2 w-full min-w-0 overflow-hidden">
                        <div 
                          className="w-3 h-3 rounded-full"
                          style={{ backgroundColor: agent.color || '#6366f1' }}
                        />
                        <h4 className="font-medium truncate max-w-full min-w-0">{agent.name}</h4>
                        <Badge variant="secondary" className="shrink-0">{agent.category}</Badge>
                        <Badge variant="outline" className="shrink-0">{filteredDocs.length} docs</Badge>
                      </div>
                      
                      <div className="space-y-2 ml-0 md:ml-5 w-full min-w-0 overflow-hidden">
                        {filteredDocs.map((doc) => (
                          <div
                            key={doc.id}
                            className="p-3 border rounded-lg hover:bg-muted/50 transition-colors cursor-pointer group w-full min-w-0 overflow-hidden"
                            onClick={() => handleViewDocument(doc)}
                          >
                            {/* Row 1: Icon + Title + Description */}
                             <div className="flex items-center gap-3 w-full min-w-0 overflow-hidden">
                              <div className="w-8 h-8 bg-primary/10 rounded-lg flex items-center justify-center shrink-0">
                                <FileText className="h-4 w-4 text-primary" />
                              </div>
                              <div className="flex-1 min-w-0 overflow-hidden">
                                 <div className="flex items-center gap-2 min-w-0 overflow-hidden">
                                   <h5 className="flex-1 font-medium truncate min-w-0 group-hover:text-primary transition-colors">
                                    {doc.title}
                                  </h5>
                                  <Badge variant="outline" className="text-xs shrink-0">
                                    {doc.document_type}
                                  </Badge>
                                </div>
                                 <p className="text-sm text-muted-foreground truncate min-w-0 overflow-hidden">
                                  {doc.content.substring(0, 80)}...
                                </p>
                              </div>
                            </div>
                            
                            {/* Row 2: Actions */}
                             <div className="flex items-center justify-between gap-2 mt-2 pt-2 border-t border-border/50 w-full min-w-0 overflow-hidden">
                               <span className="flex-1 text-xs text-muted-foreground truncate min-w-0 overflow-hidden">
                                {formatDate(doc.created_at)}
                              </span>
                              <div className="flex items-center gap-1 shrink-0">
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-7 w-7"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleEdit(doc);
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
                                    handleDownload(doc);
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
                                    handleViewDocument(doc);
                                  }}
                                  title="Open in new tab"
                                >
                                  <ExternalLink className="h-3.5 w-3.5" />
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-7 w-7 text-destructive hover:text-destructive"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleDeleteClick(doc);
                                  }}
                                  title="Delete document"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </Button>
                              </div>
                            </div>
                          </div>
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
    </div>
  );
}
