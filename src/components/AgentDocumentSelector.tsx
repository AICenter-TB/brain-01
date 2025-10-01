import { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Badge } from '@/components/ui/badge';
import { FileText } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { format } from 'date-fns';

interface AgentDocument {
  id: string;
  title: string;
  content: string;
  document_type: string;
  created_at: string;
  agent_id: string;
  agents?: {
    name: string;
    category: string;
    color?: string;
  };
}

interface AgentDocumentSelectorProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: string;
  onConfirm: (selectedDocuments: AgentDocument[]) => void;
}

export function AgentDocumentSelector({ 
  open, 
  onOpenChange, 
  projectId, 
  onConfirm 
}: AgentDocumentSelectorProps) {
  const [documents, setDocuments] = useState<AgentDocument[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (open && projectId) {
      loadDocuments();
    }
  }, [open, projectId]);

  const loadDocuments = async () => {
    setLoading(true);
    try {
      const { data: documentsData, error: docsError } = await supabase
        .from('agent_documents')
        .select('*')
        .eq('project_id', projectId)
        .order('created_at', { ascending: false });

      if (docsError) throw docsError;

      const agentIds = [...new Set(documentsData?.map(doc => doc.agent_id) || [])];
      const { data: agentsData } = await supabase
        .from('agents')
        .select('id, name, category, color')
        .in('id', agentIds);

      const documentsWithAgents = (documentsData || []).map(doc => ({
        ...doc,
        agents: agentsData?.find(agent => agent.id === doc.agent_id) || {
          name: 'Unknown Agent',
          category: 'Unknown',
          color: '#6366f1'
        }
      }));

      setDocuments(documentsWithAgents);
    } catch (error) {
      console.error('Error loading documents:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleToggle = (documentId: string) => {
    setSelectedIds(prev => {
      const newSet = new Set(prev);
      if (newSet.has(documentId)) {
        newSet.delete(documentId);
      } else {
        newSet.add(documentId);
      }
      return newSet;
    });
  };

  const handleConfirm = () => {
    const selectedDocs = documents.filter(doc => selectedIds.has(doc.id));
    onConfirm(selectedDocs);
    setSelectedIds(new Set());
  };

  const handleCancel = () => {
    setSelectedIds(new Set());
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Select Documents to Include</DialogTitle>
          <p className="text-sm text-muted-foreground">
            Choose existing agent documents to provide additional context for the analysis.
          </p>
        </DialogHeader>

        <ScrollArea className="h-96 pr-4">
          {loading ? (
            <div className="flex items-center justify-center py-8">
              <p className="text-sm text-muted-foreground">Loading documents...</p>
            </div>
          ) : documents.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-8 text-center">
              <FileText className="h-12 w-12 text-muted-foreground mb-3 opacity-50" />
              <p className="text-sm text-muted-foreground">
                No documents available yet. This will be the first document generated for this project.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {documents.map((doc) => (
                <div
                  key={doc.id}
                  className="flex items-start gap-3 p-3 border rounded-lg hover:bg-muted/30 cursor-pointer transition-colors"
                  onClick={() => handleToggle(doc.id)}
                >
                  <Checkbox
                    checked={selectedIds.has(doc.id)}
                    onCheckedChange={() => handleToggle(doc.id)}
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <div 
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: doc.agents?.color || '#6366f1' }}
                      />
                      <h4 className="font-medium text-sm truncate">{doc.title}</h4>
                    </div>
                    <div className="flex items-center gap-2 mb-2">
                      <Badge variant="secondary" className="text-xs">
                        {doc.agents?.name || 'Unknown Agent'}
                      </Badge>
                      <Badge variant="outline" className="text-xs">
                        {doc.document_type}
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground line-clamp-2 mb-1">
                      {doc.content.substring(0, 150)}...
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {format(new Date(doc.created_at), 'MMM dd, yyyy')}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </ScrollArea>

        <DialogFooter>
          <Button variant="outline" onClick={handleCancel}>
            Cancel
          </Button>
          <Button onClick={handleConfirm}>
            Continue with {selectedIds.size} document{selectedIds.size !== 1 ? 's' : ''}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}