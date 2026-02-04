import { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Input } from '@/components/ui/input';
import { FileText, Search, Calendar, FileType, Hash, AlertCircle, Loader2 } from 'lucide-react';

interface Document {
  item_id: string;
  file_name: string;
  tipo_documento: string;
  cliente: string;
  projeto: string;
  word_count: number;
  data_formatada: string;
}

interface ProjectDocumentsModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectName: string;
  clientName: string;
}

const BAKERY_FUNCTION_URL = 'https://dmlbkuaohfxhresubrgo.supabase.co/functions/v1/bakery-catalog';

export function ProjectDocumentsModal({
  open,
  onOpenChange,
  projectName,
  clientName,
}: ProjectDocumentsModalProps) {
  const [documents, setDocuments] = useState<Document[]>([]);
  const [totalCount, setTotalCount] = useState<number>(0);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');

  useEffect(() => {
    if (open && projectName) {
      loadDocuments();
    } else if (!open) {
      // Reset state when modal closes
      setDocuments([]);
      setSearchTerm('');
      setError(null);
    }
  }, [open, projectName]);

  const loadDocuments = async () => {
    setIsLoading(true);
    setError(null);
    setDocuments([]);

    try {
      console.log('[ProjectDocumentsModal] Fetching documents for:', projectName);
      
      const response = await fetch(BAKERY_FUNCTION_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'list_project_documents',
          project: projectName,
          limit: 5000, // Request up to 5000 documents
        }),
      });

      const data = await response.json();
      console.log('[ProjectDocumentsModal] Response:', { 
        success: data.success, 
        count: data.documents?.length,
        total: data.total 
      });

      if (data.success && data.documents && Array.isArray(data.documents)) {
        setDocuments(data.documents);
        setTotalCount(data.total || data.documents.length);
      } else if (data.error) {
        setError(data.error);
      } else {
        setError('Unexpected response format');
      }
    } catch (err) {
      console.error('[ProjectDocumentsModal] Failed to load documents:', err);
      setError('Failed to load documents. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  const filteredDocuments = documents.filter((doc) =>
    doc.file_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    doc.tipo_documento?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const getFileExtension = (fileName: string) => {
    if (!fileName) return 'DOC';
    const parts = fileName.split('.');
    return parts.length > 1 ? parts.pop()?.toUpperCase() : 'DOC';
  };

  const getExtensionColor = (ext: string) => {
    const colors: Record<string, string> = {
      PDF: 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400',
      DOCX: 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400',
      DOC: 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400',
      XLSX: 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400',
      XLS: 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400',
      PPTX: 'bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400',
      PPT: 'bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400',
      TXT: 'bg-gray-100 text-gray-700 dark:bg-gray-900/30 dark:text-gray-400',
    };
    return colors[ext] || 'bg-muted text-muted-foreground';
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl h-[85vh] flex flex-col p-0">
        <DialogHeader className="px-6 pt-6 pb-4 border-b">
          <DialogTitle className="flex items-center gap-2">
            <FileText className="h-5 w-5 text-primary" />
            Documents: {projectName}
          </DialogTitle>
          {clientName && clientName !== projectName && (
            <p className="text-sm text-muted-foreground">Client: {clientName}</p>
          )}
        </DialogHeader>

        <div className="flex-1 flex flex-col min-h-0 px-6 py-4 gap-4">
          {/* Search */}
          <div className="relative flex-shrink-0">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search documents..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-9"
            />
          </div>

          {/* Stats */}
          <div className="flex items-center gap-4 text-sm text-muted-foreground flex-shrink-0">
            <span className="flex items-center gap-1">
              <Hash className="h-3.5 w-3.5" />
              {isLoading ? (
                <span className="flex items-center gap-1">
                  <Loader2 className="h-3 w-3 animate-spin" />
                  Loading...
                </span>
              ) : (
                <>
                  {searchTerm ? (
                    <>{filteredDocuments.length} of {totalCount} documents</>
                  ) : (
                    <>{totalCount} document{totalCount !== 1 ? 's' : ''}</>
                  )}
                </>
              )}
            </span>
          </div>

          {/* Document List - Fixed height ScrollArea */}
          <div className="flex-1 min-h-0">
            <ScrollArea className="h-full pr-4">
              {isLoading ? (
                <div className="space-y-3">
                  {Array.from({ length: 12 }).map((_, i) => (
                    <Skeleton key={i} className="h-16 w-full rounded-lg" />
                  ))}
                </div>
              ) : error ? (
                <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
                  <AlertCircle className="h-12 w-12 mb-4 text-destructive/50" />
                  <p className="text-sm">{error}</p>
                  <button 
                    onClick={loadDocuments}
                    className="mt-4 text-primary hover:underline text-sm"
                  >
                    Try again
                  </button>
                </div>
              ) : filteredDocuments.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
                  <FileText className="h-12 w-12 mb-4 opacity-50" />
                  <p className="text-sm">
                    {searchTerm ? 'No documents match your search' : 'No documents found'}
                  </p>
                </div>
              ) : (
                <div className="space-y-2 pb-4">
                  {filteredDocuments.map((doc, index) => {
                    const ext = getFileExtension(doc.file_name);
                    return (
                      <div
                        key={doc.item_id || `doc-${index}`}
                        className="flex items-start gap-3 p-3 rounded-lg border border-border/50 bg-muted/30 hover:bg-muted/50 transition-colors"
                      >
                        <div className="flex-shrink-0">
                          <Badge className={`text-[10px] font-mono ${getExtensionColor(ext || 'DOC')}`}>
                            {ext}
                          </Badge>
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium truncate" title={doc.file_name}>
                            {doc.file_name || 'Untitled Document'}
                          </p>
                          <div className="flex flex-wrap items-center gap-3 mt-1 text-xs text-muted-foreground">
                            {doc.tipo_documento && (
                              <span className="flex items-center gap-1">
                                <FileType className="h-3 w-3" />
                                {doc.tipo_documento}
                              </span>
                            )}
                            {doc.data_formatada && (
                              <span className="flex items-center gap-1">
                                <Calendar className="h-3 w-3" />
                                {doc.data_formatada}
                              </span>
                            )}
                            {doc.word_count > 0 && (
                              <span>{doc.word_count.toLocaleString()} words</span>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </ScrollArea>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
