import { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Input } from '@/components/ui/input';
import { FileText, Search, Calendar, FileType, Hash } from 'lucide-react';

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
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');

  useEffect(() => {
    if (open && projectName) {
      loadDocuments();
    }
  }, [open, projectName]);

  const loadDocuments = async () => {
    setIsLoading(true);
    setError(null);

    try {
      const response = await fetch(BAKERY_FUNCTION_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'list_project_documents',
          project: projectName,
          limit: 500,
        }),
      });

      const data = await response.json();

      if (data.documents && Array.isArray(data.documents)) {
        setDocuments(data.documents);
      } else if (data.error) {
        setError(data.error);
      }
    } catch (err) {
      console.error('Failed to load documents:', err);
      setError('Falha ao carregar documentos');
    } finally {
      setIsLoading(false);
    }
  };

  const filteredDocuments = documents.filter((doc) =>
    doc.file_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    doc.tipo_documento?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const getFileExtension = (fileName: string) => {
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
      <DialogContent className="max-w-3xl max-h-[80vh] flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileText className="h-5 w-5 text-primary" />
            Documentos: {projectName}
          </DialogTitle>
          {clientName && clientName !== projectName && (
            <p className="text-sm text-muted-foreground">Cliente: {clientName}</p>
          )}
        </DialogHeader>

        {/* Search */}
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Buscar documento..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-9"
          />
        </div>

        {/* Stats */}
        <div className="flex items-center gap-4 text-sm text-muted-foreground">
          <span className="flex items-center gap-1">
            <Hash className="h-3.5 w-3.5" />
            {filteredDocuments.length} documento{filteredDocuments.length !== 1 ? 's' : ''}
          </span>
        </div>

        {/* Document List */}
        <ScrollArea className="flex-1 -mx-6 px-6">
          {isLoading ? (
            <div className="space-y-3">
              {Array.from({ length: 8 }).map((_, i) => (
                <Skeleton key={i} className="h-16 w-full" />
              ))}
            </div>
          ) : error ? (
            <div className="text-center py-8 text-muted-foreground">
              <p>{error}</p>
            </div>
          ) : filteredDocuments.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              <FileText className="h-12 w-12 mx-auto mb-2 opacity-50" />
              <p>Nenhum documento encontrado</p>
            </div>
          ) : (
            <div className="space-y-2 pb-4">
              {filteredDocuments.map((doc) => {
                const ext = getFileExtension(doc.file_name);
                return (
                  <div
                    key={doc.item_id}
                    className="flex items-start gap-3 p-3 rounded-lg border border-border/50 bg-muted/30 hover:bg-muted/50 transition-colors"
                  >
                    <div className="flex-shrink-0">
                      <Badge className={`text-[10px] font-mono ${getExtensionColor(ext || 'DOC')}`}>
                        {ext}
                      </Badge>
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate" title={doc.file_name}>
                        {doc.file_name}
                      </p>
                      <div className="flex items-center gap-3 mt-1 text-xs text-muted-foreground">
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
                          <span>{doc.word_count.toLocaleString()} palavras</span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </ScrollArea>
      </DialogContent>
    </Dialog>
  );
}
