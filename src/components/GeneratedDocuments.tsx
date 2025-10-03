import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/use-toast';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { FileText, Download, ExternalLink, Upload, Loader2 } from 'lucide-react';
import { format } from 'date-fns';
import { PDFGenerator } from '@/lib/utils/pdfGenerator';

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
  const { user } = useAuth();
  const { toast } = useToast();
  const [isUploading, setIsUploading] = useState(false);

  const { data: documents = [], isLoading: loading, refetch } = useQuery({
    queryKey: ['agent-documents', projectId],
    queryFn: async () => {
      console.log('Fetching documents for project:', projectId);
      
      // Buscar documentos gerados
      const { data: documentsData, error: docsError } = await supabase
        .from('agent_documents')
        .select('*')
        .eq('project_id', projectId)
        .order('created_at', { ascending: false });

      if (docsError) {
        console.error('Error fetching agent documents:', docsError);
        throw docsError;
      }

      console.log('Agent documents fetched:', documentsData?.length || 0);

      // Buscar documentos upados da nova tabela
      const { data: uploadedDocsData, error: uploadedError } = await supabase
        .from('project_uploaded_documents')
        .select('*')
        .eq('project_id', projectId)
        .order('created_at', { ascending: false });

      if (uploadedError) {
        console.error('Error fetching uploaded documents:', uploadedError);
        throw uploadedError;
      }

      console.log('Uploaded documents fetched:', uploadedDocsData?.length || 0);

      // Buscar agentes separadamente
      const agentIds = [...new Set(documentsData?.map(doc => doc.agent_id).filter(Boolean) || [])];
      
      let agentsData: any[] = [];
      if (agentIds.length > 0) {
        const { data: fetchedAgents, error: agentsError } = await supabase
          .from('agents')
          .select('id, name, category, color')
          .in('id', agentIds);

        if (agentsError) {
          console.error('Error fetching agents:', agentsError);
        } else {
          agentsData = fetchedAgents || [];
        }
      }

      // Combinar documentos gerados com agentes
      const generatedDocs = (documentsData || []).map(doc => ({
        ...doc,
        agents: agentsData?.find(agent => agent.id === doc.agent_id) || {
          name: 'Unknown Agent',
          category: 'Unknown',
          color: '#6366f1'
        }
      }));

      // Formatar documentos upados para o mesmo formato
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

      const allDocs = [...generatedDocs, ...uploadedDocs];
      console.log('Total documents:', allDocs.length);
      
      return allDocs;
    },
    refetchOnMount: true,
    refetchOnWindowFocus: true,
    staleTime: 0,
  });

  useEffect(() => {
    // Subscribe to new documents for real-time updates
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
          console.log('New agent document created, invalidating query...');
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
          console.log('New uploaded document created, invalidating query...');
          queryClient.invalidateQueries({ queryKey: ['agent-documents', projectId] });
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [projectId, queryClient]);

  // Group documents by agent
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
      const pdf = pdfGenerator.generate({
        title: document.title,
        agentName: document.agents?.name || 'Unknown',
        date: formatDate(document.created_at),
        content: document.content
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
        content: document.content
      });
      
      const sanitizedTitle = document.title.replace(/[^a-z0-9]/gi, '-').toLowerCase();
      const timestamp = format(new Date(), 'yyyy-MM-dd');
      const filename = `${sanitizedTitle}-${timestamp}.pdf`;
      
      pdfGenerator.save(filename);
    } catch (error) {
      console.error('Error generating PDF:', error);
    }
  };

  const formatDate = (dateString: string) => {
    return format(new Date(dateString), "MMM dd, yyyy 'at' HH:mm");
  };

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    if (!projectId || !user) {
      toast({
        title: "Erro",
        description: "Projeto ou usuário não identificado",
        variant: "destructive",
      });
      return;
    }

    setIsUploading(true);

    try {
      // Upload file to storage
      const fileExt = file.name.split('.').pop();
      const fileName = `${Math.random()}.${fileExt}`;
      const filePath = `${projectId}/${fileName}`;

      const { error: uploadError } = await supabase.storage
        .from('agent-documents')
        .upload(filePath, file);

      if (uploadError) {
        console.error('Error uploading file:', uploadError);
        throw uploadError;
      }

      // Create document record in new table
      const { data: documentData, error: documentError } = await supabase
        .from('project_uploaded_documents')
        .insert({
          project_id: projectId,
          user_id: user.id,
          title: file.name,
          file_path: filePath,
          file_type: file.type,
          file_size: file.size,
          content: '', // Will be extracted during vectorization
          metadata: {
            original_name: file.name,
          }
        })
        .select()
        .single();

      if (documentError) {
        console.error('Error creating document record:', documentError);
        throw documentError;
      }

      // Vectorize the document
      const { error: vectorizeError } = await supabase.functions.invoke('vectorize-uploaded-document', {
        body: { document_id: documentData.id }
      });

      if (vectorizeError) {
        console.error('Error vectorizing document:', vectorizeError);
        // Don't throw - document is uploaded, vectorization can be retried
      }

      toast({
        title: "Sucesso",
        description: "Arquivo enviado e vetorizado com sucesso!",
      });

      queryClient.invalidateQueries({ queryKey: ['agent-documents', projectId] });
      queryClient.invalidateQueries({ queryKey: ['uploaded-documents', projectId] });
    } catch (error: any) {
      console.error('Error uploading file:', error);
      toast({
        title: "Erro no Upload",
        description: error.message || "Erro ao enviar arquivo",
        variant: "destructive",
      });
    } finally {
      setIsUploading(false);
      event.target.value = '';
    }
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

  const uploadedDocuments = documents.filter(doc => doc.document_type === 'uploaded');
  const generatedDocuments = documents.filter(doc => doc.document_type !== 'uploaded');

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FileText className="h-5 w-5" />
            Generated Documents ({generatedDocuments.length})
          </CardTitle>
        </CardHeader>
        <CardContent>
          {generatedDocuments.length === 0 ? (
            <p className="text-muted-foreground">
              No documents generated yet. Agents will create documents when performing analyses.
            </p>
          ) : (
            <div className="space-y-6">
              {Object.entries(groupedDocuments)
                .filter(([_, docs]) => docs.some(d => d.document_type !== 'uploaded'))
                .map(([agentId, agentDocs]) => {
                  const agent = agentDocs[0]?.agents;
                  if (!agent) return null;
                  const filteredDocs = agentDocs.filter(d => d.document_type !== 'uploaded');
                  if (filteredDocs.length === 0) return null;

                  return (
                    <div key={agentId} className="space-y-3">
                      <div className="flex items-center gap-2">
                        <div 
                          className="w-3 h-3 rounded-full"
                          style={{ backgroundColor: agent.color || '#6366f1' }}
                        />
                        <h4 className="font-medium">{agent.name}</h4>
                        <Badge variant="secondary">{agent.category}</Badge>
                        <Badge variant="outline">{filteredDocs.length} docs</Badge>
                      </div>
                      
                      <div className="space-y-2 ml-0 md:ml-5">
                        {filteredDocs.map((doc) => (
                          <div
                            key={doc.id}
                            className="flex flex-col sm:flex-row sm:items-center gap-3 p-3 border rounded-lg hover:bg-muted/50 transition-colors cursor-pointer group"
                            onClick={() => handleViewDocument(doc)}
                          >
                            <div className="flex items-start gap-3 flex-1 min-w-0">
                              <div className="w-10 h-10 bg-primary/10 rounded-lg flex items-center justify-center shrink-0">
                                <FileText className="h-5 w-5 text-primary" />
                              </div>
                              <div className="flex-1 min-w-0">
                                <h5 className="font-medium break-words group-hover:text-primary transition-colors">
                                  {doc.title}
                                </h5>
                                <p className="text-sm text-muted-foreground line-clamp-2">
                                  {doc.content.substring(0, 100)}...
                                </p>
                                <p className="text-xs text-muted-foreground mt-1">
                                  {formatDate(doc.created_at)}
                                </p>
                              </div>
                            </div>
                            
                            <div className="flex items-center gap-2 sm:flex-col sm:items-end">
                              <Badge variant="outline" className="text-xs whitespace-nowrap">
                                {doc.document_type}
                              </Badge>
                              <div className="flex items-center gap-1">
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleDownload(doc);
                                  }}
                                >
                                  <Download className="h-4 w-4" />
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleViewDocument(doc);
                                  }}
                                >
                                  <ExternalLink className="h-4 w-4" />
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

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Upload className="h-5 w-5" />
            Upload Documents
          </CardTitle>
          <p className="text-sm text-muted-foreground">
            Upload .txt files to use as context for agents
          </p>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <input
              type="file"
              accept=".txt"
              onChange={handleFileUpload}
              disabled={isUploading}
              className="hidden"
              id="document-upload"
            />
            <label htmlFor="document-upload">
              <Button
                type="button"
                variant="outline"
                className="w-full"
                disabled={isUploading}
                asChild
              >
                <span className="cursor-pointer">
                  {isUploading ? (
                    <>
                      <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                      Uploading...
                    </>
                  ) : (
                    <>
                      <Upload className="h-4 w-4 mr-2" />
                      Upload TXT File
                    </>
                  )}
                </span>
              </Button>
            </label>
          </div>

          {uploadedDocuments.length > 0 && (
            <div className="space-y-2">
              <h4 className="text-sm font-medium">Documentos Vetorizados ({uploadedDocuments.length})</h4>
              <div className="max-h-[300px] overflow-y-auto space-y-2 pr-2">
                {uploadedDocuments.map((doc) => (
                  <div
                    key={doc.id}
                    className="flex items-center gap-3 p-3 border rounded-lg hover:bg-muted/50 transition-colors"
                  >
                    <div className="w-8 h-8 bg-emerald-500/10 rounded-lg flex items-center justify-center shrink-0">
                      <FileText className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-medium text-sm truncate">{doc.title}</p>
                      <p className="text-xs text-muted-foreground">
                        {formatDate(doc.created_at)}
                      </p>
                    </div>
                    <Badge variant="outline" className="text-xs bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800">
                      Vetorizado
                    </Badge>
                  </div>
                ))}
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}