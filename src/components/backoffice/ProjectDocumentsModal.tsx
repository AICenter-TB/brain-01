import { useState, useEffect, useMemo } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { FileText, Search, Calendar, FileType, Hash, AlertCircle, Loader2, X, MessageSquare, CheckSquare } from 'lucide-react';

export interface SelectedDocument {
  item_id: string;
  file_name: string;
  tipo_documento: string;
  word_count: number;
}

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
  onSelectDocuments?: (docs: SelectedDocument[]) => void;
}

const BAKERY_FUNCTION_URL = 'https://dmlbkuaohfxhresubrgo.supabase.co/functions/v1/bakery-catalog';

// Helper to parse date from filename or formatted date
function parseDateFromDocument(doc: Document): Date | null {
  const fileName = doc.file_name || '';
  const dataFormatada = doc.data_formatada || '';
  
  // Try to parse from data_formatada first (format: "DD/MM/YYYY" or "16/03/2023")
  if (dataFormatada) {
    // Handle DD/MM/YYYY format (common in Portuguese)
    const brMatch = dataFormatada.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
    if (brMatch) {
      const day = parseInt(brMatch[1], 10);
      const month = parseInt(brMatch[2], 10) - 1;
      const year = parseInt(brMatch[3], 10);
      return new Date(year, month, day);
    }
    
    // Try native parsing as fallback
    const parsed = new Date(dataFormatada);
    if (!isNaN(parsed.getTime())) return parsed;
  }
  
  // Try DD/MM/YYYY from filename
  const slashMatch = fileName.match(/(\d{1,2})\/(\d{1,2})\/(\d{2,4})/);
  if (slashMatch) {
    const day = parseInt(slashMatch[1], 10);
    const month = parseInt(slashMatch[2], 10) - 1;
    let year = parseInt(slashMatch[3], 10);
    if (year < 100) year += 2000;
    return new Date(year, month, day);
  }
  
  // Try DD.MM.YY or DD.MM.YYYY from filename
  const dotMatch = fileName.match(/(\d{1,2})\.(\d{1,2})\.(\d{2,4})/);
  if (dotMatch) {
    const day = parseInt(dotMatch[1], 10);
    const month = parseInt(dotMatch[2], 10) - 1;
    let year = parseInt(dotMatch[3], 10);
    if (year < 100) year += 2000;
    return new Date(year, month, day);
  }
  
  // Try YYYY-MM-DD from filename (ISO format)
  const isoMatch = fileName.match(/(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) {
    return new Date(parseInt(isoMatch[1]), parseInt(isoMatch[2]) - 1, parseInt(isoMatch[3]));
  }
  
  // Try patterns like [28_julho] or month names
  const monthNames: Record<string, number> = {
    'jan': 0, 'janeiro': 0, 'fev': 1, 'fevereiro': 1, 'mar': 2, 'março': 2,
    'abr': 3, 'abril': 3, 'mai': 4, 'maio': 4, 'jun': 5, 'junho': 5,
    'jul': 6, 'julho': 6, 'ago': 7, 'agosto': 7, 'set': 8, 'setembro': 8,
    'out': 9, 'outubro': 9, 'nov': 10, 'novembro': 10, 'dez': 11, 'dezembro': 11
  };
  
  const monthPattern = fileName.toLowerCase().match(/(\d{1,2})[_\s-]?(janeiro|fevereiro|março|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro|jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)/);
  if (monthPattern) {
    const day = parseInt(monthPattern[1], 10);
    const month = monthNames[monthPattern[2]];
    // Try to find year in filename
    const yearMatch = fileName.match(/20\d{2}/);
    const year = yearMatch ? parseInt(yearMatch[0], 10) : new Date().getFullYear();
    return new Date(year, month, day);
  }
  
  return null;
}

export function ProjectDocumentsModal({
  open,
  onOpenChange,
  projectName,
  clientName,
  onSelectDocuments,
}: ProjectDocumentsModalProps) {
  const [documents, setDocuments] = useState<Document[]>([]);
  const [totalCount, setTotalCount] = useState<number>(0);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  
  // Date range filter
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  
  // Document selection
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (open && projectName) {
      loadDocuments();
    } else if (!open) {
      // Reset state when modal closes
      setDocuments([]);
      setSearchTerm('');
      setStartDate('');
      setEndDate('');
      setError(null);
      setSelectedIds(new Set());
    }
  }, [open, projectName]);

  const toggleDocumentSelection = (itemId: string) => {
    setSelectedIds(prev => {
      const newSet = new Set(prev);
      if (newSet.has(itemId)) {
        newSet.delete(itemId);
      } else {
        newSet.add(itemId);
      }
      return newSet;
    });
  };

  const selectAllVisible = () => {
    const allIds = filteredDocuments.map(d => d.item_id);
    setSelectedIds(new Set(allIds));
  };

  const clearSelection = () => {
    setSelectedIds(new Set());
  };

  const handleUseInChat = () => {
    if (!onSelectDocuments || selectedIds.size === 0) return;
    
    const selectedDocs: SelectedDocument[] = documents
      .filter(d => selectedIds.has(d.item_id))
      .map(d => ({
        item_id: d.item_id,
        file_name: d.file_name,
        tipo_documento: d.tipo_documento,
        word_count: d.word_count,
      }));
    
    onSelectDocuments(selectedDocs);
    onOpenChange(false);
  };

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
          // SEM LIMITE - carrega todos os documentos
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

  // Filter documents by search term and date range
  const filteredDocuments = useMemo(() => {
    return documents.filter((doc) => {
      // Text filter
      const matchesText = 
        doc.file_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        doc.tipo_documento?.toLowerCase().includes(searchTerm.toLowerCase());
      
      if (!matchesText) return false;
      
      // Date range filter - only apply if dates are set
      if (startDate || endDate) {
        const docDate = parseDateFromDocument(doc);
        
        // If we can't parse the date and filter is active, EXCLUDE the document
        if (!docDate) return false;
        
        if (startDate) {
          const start = new Date(startDate);
          start.setHours(0, 0, 0, 0);
          if (docDate < start) return false;
        }
        
        if (endDate) {
          const end = new Date(endDate);
          end.setHours(23, 59, 59, 999); // Include entire end day
          if (docDate > end) return false;
        }
      }
      
      return true;
    });
  }, [documents, searchTerm, startDate, endDate]);

  const clearDateFilters = () => {
    setStartDate('');
    setEndDate('');
  };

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
          {/* Filters Section */}
          <div className="flex flex-col gap-3 flex-shrink-0">
            {/* Search */}
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search documents..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-9"
              />
            </div>
            
            {/* Date Range Filter */}
            <div className="flex flex-wrap items-end gap-3">
              <div className="flex-1 min-w-[140px]">
                <Label htmlFor="start-date" className="text-xs text-muted-foreground mb-1 block">
                  From
                </Label>
                <Input
                  id="start-date"
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="h-9 text-sm"
                />
              </div>
              <div className="flex-1 min-w-[140px]">
                <Label htmlFor="end-date" className="text-xs text-muted-foreground mb-1 block">
                  To
                </Label>
                <Input
                  id="end-date"
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="h-9 text-sm"
                />
              </div>
              {(startDate || endDate) && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={clearDateFilters}
                  className="h-9 px-2 text-muted-foreground hover:text-foreground"
                >
                  <X className="h-4 w-4 mr-1" />
                  Clear
                </Button>
              )}
            </div>
          </div>

          {/* Stats & Selection Controls */}
          <div className="flex items-center justify-between gap-4 text-sm text-muted-foreground flex-shrink-0 border-t pt-3">
            <span className="flex items-center gap-1.5">
              <Hash className="h-3.5 w-3.5" />
              {isLoading ? (
                <span className="flex items-center gap-1">
                  <Loader2 className="h-3 w-3 animate-spin" />
                  Loading...
                </span>
              ) : (
                <>
                  <span className="font-medium text-foreground">{filteredDocuments.length}</span>
                  {(searchTerm || startDate || endDate) && filteredDocuments.length !== totalCount ? (
                    <span>of {totalCount} documents (filtered)</span>
                  ) : (
                    <span>document{totalCount !== 1 ? 's' : ''}</span>
                  )}
                </>
              )}
            </span>
            
            {/* Selection controls */}
            {onSelectDocuments && !isLoading && filteredDocuments.length > 0 && (
              <div className="flex items-center gap-2">
                {selectedIds.size > 0 && (
                  <Badge variant="default" className="text-xs">
                    {selectedIds.size} selected
                  </Badge>
                )}
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={selectAllVisible}
                  className="h-7 text-xs px-2"
                >
                  <CheckSquare className="h-3 w-3 mr-1" />
                  Select all
                </Button>
                {selectedIds.size > 0 && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={clearSelection}
                    className="h-7 text-xs px-2"
                  >
                    <X className="h-3 w-3 mr-1" />
                    Clear
                  </Button>
                )}
              </div>
            )}
            
            {(startDate || endDate) && (
              <span className="flex items-center gap-1 text-xs">
                <Calendar className="h-3 w-3" />
                {startDate && endDate ? `${startDate} to ${endDate}` : startDate ? `From ${startDate}` : `Until ${endDate}`}
              </span>
            )}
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
                    const isSelected = selectedIds.has(doc.item_id);
                    return (
                      <div
                        key={doc.item_id || `doc-${index}`}
                        className={`flex items-start gap-3 p-3 rounded-lg border transition-colors cursor-pointer ${
                          isSelected 
                            ? 'border-primary bg-primary/5' 
                            : 'border-border/50 bg-muted/30 hover:bg-muted/50'
                        }`}
                        onClick={() => onSelectDocuments && toggleDocumentSelection(doc.item_id)}
                      >
                        {/* Checkbox for selection */}
                        {onSelectDocuments && (
                          <div className="flex-shrink-0 pt-0.5">
                            <Checkbox
                              checked={isSelected}
                              onCheckedChange={() => toggleDocumentSelection(doc.item_id)}
                              onClick={(e) => e.stopPropagation()}
                            />
                          </div>
                        )}
                        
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

        {/* Footer with Use in Chat button */}
        {onSelectDocuments && selectedIds.size > 0 && (
          <DialogFooter className="px-6 py-4 border-t">
            <div className="flex items-center justify-between w-full">
              <span className="text-sm text-muted-foreground">
                {selectedIds.size} document{selectedIds.size !== 1 ? 's' : ''} selected
              </span>
              <Button onClick={handleUseInChat} className="gap-2">
                <MessageSquare className="h-4 w-4" />
                Use in Chat
              </Button>
            </div>
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  );
}
