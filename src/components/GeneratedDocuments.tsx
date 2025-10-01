import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { FileText, Download, ExternalLink } from 'lucide-react';
import { format } from 'date-fns';
import { enUS } from 'date-fns/locale';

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
  const [documents, setDocuments] = useState<AgentDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [groupedDocuments, setGroupedDocuments] = useState<Record<string, AgentDocument[]>>({});

  useEffect(() => {
    loadDocuments();

    // Subscribe to new documents
    const channel = supabase
      .channel('agent_documents_changes')
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'agent_documents',
          filter: `project_id=eq.${projectId}`
        },
        () => {
          console.log('New document created, reloading...');
          loadDocuments();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [projectId]);

  const loadDocuments = async () => {
    try {
      // First get documents
      const { data: documentsData, error: docsError } = await supabase
        .from('agent_documents')
        .select('*')
        .eq('project_id', projectId)
        .order('created_at', { ascending: true });

      if (docsError) throw docsError;

      // Then get agents separately
      const agentIds = [...new Set(documentsData?.map(doc => doc.agent_id) || [])];
      const { data: agentsData, error: agentsError } = await supabase
        .from('agents')
        .select('id, name, category, color')
        .in('id', agentIds);

      if (agentsError) throw agentsError;

      // Combine the data
      const documentsWithAgents = (documentsData || []).map(doc => ({
        ...doc,
        agents: agentsData?.find(agent => agent.id === doc.agent_id) || {
          name: 'Unknown Agent',
          category: 'Unknown',
          color: '#6366f1'
        }
      }));

      setDocuments(documentsWithAgents);
      
      // Group documents by agent
      const grouped = documentsWithAgents.reduce((acc, doc) => {
        const agentId = doc.agent_id;
        if (!acc[agentId]) {
          acc[agentId] = [];
        }
        acc[agentId].push(doc);
        return acc;
      }, {} as Record<string, AgentDocument[]>);

      setGroupedDocuments(grouped);
    } catch (error) {
      console.error('Error loading documents:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleViewDocument = (document: AgentDocument) => {
    // Open document in new tab
    window.open(`/documents/${document.id}`, '_blank');
  };

  const handleDownload = async (document: AgentDocument) => {
    if (document.file_url) {
      window.open(document.file_url, '_blank');
    } else {
      // Create a text file from content
      const blob = new Blob([document.content], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = window.document.createElement('a');
      link.href = url;
      link.download = `${document.title}.txt`;
      window.document.body.appendChild(link);
      link.click();
      window.document.body.removeChild(link);
      URL.revokeObjectURL(url);
    }
  };

  const formatDate = (dateString: string) => {
    return format(new Date(dateString), "MMM dd, yyyy 'at' HH:mm", {
      locale: enUS
    });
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

  return (
    <Card>
      <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FileText className="h-5 w-5" />
            Generated Documents ({documents.length})
          </CardTitle>
      </CardHeader>
      <CardContent>
        <ScrollArea className="h-96">
          <div className="space-y-6">
            {Object.entries(groupedDocuments).map(([agentId, agentDocs]) => {
              const agent = agentDocs[0]?.agents;
              if (!agent) return null;

              return (
                <div key={agentId} className="space-y-3">
                  <div className="flex items-center gap-2">
                    <div 
                      className="w-3 h-3 rounded-full"
                      style={{ backgroundColor: agent.color || '#6366f1' }}
                    />
                    <h4 className="font-medium">{agent.name}</h4>
                    <Badge variant="secondary">{agent.category}</Badge>
                    <Badge variant="outline">{agentDocs.length} docs</Badge>
                  </div>
                  
                  <div className="space-y-2 ml-0 md:ml-5">
                    {agentDocs.map((doc) => (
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
        </ScrollArea>
      </CardContent>
    </Card>
  );
}