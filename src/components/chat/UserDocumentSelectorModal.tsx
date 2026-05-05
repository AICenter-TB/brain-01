/**
 * UserDocumentSelectorModal — Modal for managing user-level vectorized documents.
 * Users can upload, vectorize, select/deselect docs as chat context, and delete.
 */

import { useState, useCallback, useRef } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { entityApi } from "@/lib/secureClient";
import { Progress } from "@/components/ui/progress";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  FileText,
  Loader2,
  Trash2,
  CheckCircle2,
  XCircle,
  Clock,
  File,
  Upload,
  FolderSearch,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import * as pdfjsLib from "pdfjs-dist";
import pdfjsWorker from "pdfjs-dist/build/pdf.worker.mjs?url";

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorker;

interface UserDocumentSelectorModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  userId: string;
  selectedDocIds: string[];
  onSelectionChange: (ids: string[]) => void;
}

interface UserDoc {
  id: string;
  file_name: string;
  file_type: string | null;
  file_size: number | null;
  extraction_status: string;
  extraction_error: string | null;
  chunk_count: number | null;
  total_chunks: number | null;
  processed_chunks: number | null;
  created_at: string;
}

const MAX_FILE_SIZE = 10 * 1024 * 1024;
const ACCEPTED_FILE_TYPES = ".pdf,.txt,.html,.htm";
const SERVER_PDF_EXTRACTION_MAX_SIZE = 2 * 1024 * 1024;

async function extractPdfTextInBrowser(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: new Uint8Array(buffer) }).promise;
  const pages: string[] = [];

  for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
    const page = await pdf.getPage(pageNumber);
    const textContent = await page.getTextContent();
    const text = textContent.items
      .map((item) => ('str' in item ? item.str : ''))
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (text) pages.push(`--- Page ${pageNumber} ---\n${text}`);
  }

  return pages.join('\n\n').trim();
}

function formatFileSize(bytes: number | null): string {
  if (!bytes) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function StatusBadge({ status }: { status: string }) {
  switch (status) {
    case "completed":
      return (
        <Badge variant="outline" className="text-[10px] gap-1 text-green-500 border-green-500/30">
          <CheckCircle2 className="h-3 w-3" /> Ready
        </Badge>
      );
    case "processing":
      return (
        <Badge variant="outline" className="text-[10px] gap-1 text-yellow-500 border-yellow-500/30">
          <Loader2 className="h-3 w-3 animate-spin" /> Processing
        </Badge>
      );
    case "pending":
      return (
        <Badge variant="outline" className="text-[10px] gap-1 text-muted-foreground">
          <Clock className="h-3 w-3" /> Pending
        </Badge>
      );
    case "failed":
      return (
        <Badge variant="outline" className="text-[10px] gap-1 text-destructive border-destructive/30">
          <XCircle className="h-3 w-3" /> Failed
        </Badge>
      );
    default:
      return null;
  }
}

async function fileToBase64(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export function UserDocumentSelectorModal({
  open,
  onOpenChange,
  userId,
  selectedDocIds,
  onSelectionChange,
}: UserDocumentSelectorModalProps) {
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<UserDoc | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const { data: documents = [], isLoading } = useQuery({
    queryKey: ["user-vectorized-documents", userId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("user_vectorized_documents" as any)
        .select("id, file_name, file_type, file_size, extraction_status, extraction_error, chunk_count, total_chunks, processed_chunks, created_at")
        .eq("user_id", userId)
        .order("created_at", { ascending: false });

      if (error) throw error;
      return (data || []) as unknown as UserDoc[];
    },
    enabled: !!userId && open,
    refetchInterval: (query) => {
      const data = query.state.data as UserDoc[] | undefined;
      if (data?.some((d) => d.extraction_status === "processing")) return 3000;
      return false;
    },
  });

  const handleUpload = useCallback(async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploading(true);

    for (const file of Array.from(files)) {
      const name = file.name.toLowerCase();
      if (!name.endsWith('.pdf') && !name.endsWith('.txt') && !name.endsWith('.html') && !name.endsWith('.htm')) {
        toast.error(`"${file.name}" rejected. Only PDF, TXT and HTML are accepted.`);
        continue;
      }
      if (file.size > MAX_FILE_SIZE) {
        toast.error(`"${file.name}" exceeds 10MB limit`);
        continue;
      }

      try {
        toast.loading(`Vectorizing "${file.name}"...`, { id: `vec-${file.name}` });
        let extractedText = '';

        if (name.endsWith('.txt') || name.endsWith('.html') || name.endsWith('.htm')) {
          extractedText = await file.text();
        } else if (name.endsWith('.pdf')) {
          try {
            extractedText = await extractPdfTextInBrowser(file);
          } catch {
            extractedText = '';
          }
        }

        const base64 = !extractedText && file.size <= SERVER_PDF_EXTRACTION_MAX_SIZE ? await fileToBase64(file) : undefined;
        const res = await entityApi.call("vectorize-uploaded-document", "vectorizar_usuario", {
          file_name: file.name,
          file_type: file.type || "application/octet-stream",
          file_size: file.size,
          ...(extractedText ? { extracted_text: extractedText } : { file_base64: base64 }),
        });

        toast.dismiss(`vec-${file.name}`);

        if (res.error) {
          toast.error(`Failed to vectorize "${file.name}"`, { description: res.error });
        } else {
          toast.success(`"${file.name}" vectorized successfully`);
          // Auto-select the new document
          if (res.data?.document_id) {
            onSelectionChange([...selectedDocIds, res.data.document_id]);
          }
        }
      } catch (err: any) {
        toast.dismiss(`vec-${file.name}`);
        toast.error(`Error: ${err.message}`);
      }
    }

    setUploading(false);
    queryClient.invalidateQueries({ queryKey: ["user-vectorized-documents", userId] });
  }, [userId, queryClient, selectedDocIds, onSelectionChange]);

  const handleToggle = useCallback((docId: string) => {
    if (selectedDocIds.includes(docId)) {
      onSelectionChange(selectedDocIds.filter((id) => id !== docId));
    } else {
      onSelectionChange([...selectedDocIds, docId]);
    }
  }, [selectedDocIds, onSelectionChange]);

  const handleDelete = useCallback(async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    try {
      await supabase
        .from("user_document_chunks" as any)
        .delete()
        .eq("document_id", deleteTarget.id);

      await supabase
        .from("user_vectorized_documents" as any)
        .delete()
        .eq("id", deleteTarget.id);

      onSelectionChange(selectedDocIds.filter((id) => id !== deleteTarget.id));
      queryClient.invalidateQueries({ queryKey: ["user-vectorized-documents", userId] });
      toast.success("Document removed");
    } catch (err: any) {
      toast.error("Failed to delete", { description: err.message });
    } finally {
      setIsDeleting(false);
      setDeleteTarget(null);
    }
  }, [deleteTarget, userId, queryClient, selectedDocIds, onSelectionChange]);

  const selectAll = useCallback(() => {
    const allReady = documents
      .filter((d) => d.extraction_status === "completed")
      .map((d) => d.id);
    onSelectionChange(allReady);
  }, [documents, onSelectionChange]);

  const completedCount = documents.filter((d) => d.extraction_status === "completed").length;

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-lg max-h-[80vh] flex flex-col">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <FolderSearch className="h-5 w-5 text-primary" />
              My Documents
            </DialogTitle>
            <DialogDescription>
              Upload and vectorize documents to use as context in your chat conversations.
            </DialogDescription>
          </DialogHeader>

          {/* Upload + Actions */}
          <div className="flex items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept={ACCEPTED_FILE_TYPES}
              multiple
              className="hidden"
              onChange={(e) => { handleUpload(e.target.files); e.target.value = ''; }}
            />
            <Button
              variant="outline"
              size="sm"
              className="gap-2"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading}
            >
              {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
              Upload & Vectorize
            </Button>
            {completedCount > 0 && (
              <>
                <Button variant="ghost" size="sm" className="text-xs" onClick={selectAll}>
                  Select All
                </Button>
                <Button variant="ghost" size="sm" className="text-xs" onClick={() => onSelectionChange([])}>
                  Deselect All
                </Button>
              </>
            )}
            <div className="flex-1" />
            <Badge variant="secondary" className="text-xs">
              {selectedDocIds.length}/{completedCount} selected
            </Badge>
          </div>

          {/* Document List */}
          <ScrollArea className="flex-1 min-h-0 -mx-1 px-1">
            <div className="space-y-1 py-1">
              {isLoading ? (
                Array.from({ length: 3 }).map((_, i) => (
                  <div key={i} className="h-14 rounded-lg bg-muted animate-pulse" />
                ))
              ) : documents.length === 0 ? (
                <div className="text-center py-10 space-y-2">
                  <File className="h-10 w-10 mx-auto text-muted-foreground/50" />
                  <p className="text-sm text-muted-foreground">No documents yet</p>
                  <p className="text-xs text-muted-foreground">Upload PDFs, TXT, or other files to chat with them</p>
                </div>
              ) : (
                documents.map((doc) => {
                  const isReady = doc.extraction_status === "completed";
                  const isSelected = selectedDocIds.includes(doc.id);

                  return (
                    <div
                      key={doc.id}
                      className={cn(
                        "group flex items-center gap-3 p-2.5 rounded-lg transition-colors",
                        isSelected && "bg-primary/5 border border-primary/20",
                        !isSelected && "hover:bg-muted/50"
                      )}
                    >
                      <Checkbox
                        checked={isSelected}
                        disabled={!isReady}
                        onCheckedChange={() => handleToggle(doc.id)}
                        className="h-4 w-4"
                      />
                      <FileText className="h-4 w-4 text-muted-foreground shrink-0" />
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium truncate">{doc.file_name}</p>
                        <div className="flex items-center gap-2">
                          <StatusBadge status={doc.extraction_status} />
                          <span className="text-[10px] text-muted-foreground">
                            {formatFileSize(doc.file_size)}
                          </span>
                          {doc.chunk_count != null && doc.chunk_count > 0 && (
                            <span className="text-[10px] text-muted-foreground">
                              {doc.chunk_count} chunks
                            </span>
                          )}
                        </div>
                        {doc.extraction_status === 'processing' && doc.total_chunks != null && doc.total_chunks > 0 && (
                          <div className="mt-1.5 space-y-0.5">
                            <Progress
                              value={Math.round(((doc.processed_chunks || 0) / doc.total_chunks) * 100)}
                              className="h-1.5"
                            />
                            <p className="text-[10px] text-muted-foreground">
                              Embedding... {doc.processed_chunks || 0}/{doc.total_chunks} chunks ({Math.round(((doc.processed_chunks || 0) / doc.total_chunks) * 100)}%)
                            </p>
                          </div>
                        )}
                        {doc.extraction_error && (
                          <p className="text-[10px] text-destructive truncate">{doc.extraction_error}</p>
                        )}
                      </div>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 opacity-100 md:opacity-0 md:group-hover:opacity-100 text-muted-foreground hover:text-destructive transition-opacity shrink-0"
                        onClick={() => setDeleteTarget(doc)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  );
                })
              )}
            </div>
          </ScrollArea>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation */}
      <AlertDialog open={!!deleteTarget} onOpenChange={() => setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Document</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete "{deleteTarget?.file_name}" and all its vectorized data? This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={handleDelete}
              disabled={isDeleting}
            >
              {isDeleting && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
