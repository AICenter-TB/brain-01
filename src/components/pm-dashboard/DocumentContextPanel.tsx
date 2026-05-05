/**
 * DocumentContextPanel — Lists project files with vectorization status.
 * Users can select which vectorized documents to include as RAG context
 * in the Project Chat, trigger vectorization, or remove it.
 */

import { useState, useCallback } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { entityApi } from "@/lib/secureClient";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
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
  Zap,
  Trash2,
  CheckCircle2,
  XCircle,
  Clock,
  File,
  Image,
  FileSpreadsheet,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

interface DocumentContextPanelProps {
  projectId: string;
  selectedDocumentIds: string[];
  onSelectionChange: (ids: string[]) => void;
}

interface ProjectFileWithStatus {
  id: string;
  file_name: string;
  file_type: string | null;
  file_size: number | null;
  created_at: string;
  // Vectorization status from project_uploaded_documents
  vectorization_status: "none" | "pending" | "processing" | "completed" | "failed";
  uploaded_doc_id: string | null;
  chunk_count: number | null;
  extraction_error: string | null;
}

function getFileIcon(fileType: string | null) {
  if (!fileType) return File;
  if (fileType.includes("pdf")) return FileText;
  if (fileType.includes("image")) return Image;
  if (fileType.includes("spreadsheet") || fileType.includes("excel") || fileType.includes("csv"))
    return FileSpreadsheet;
  return File;
}

function formatFileSize(bytes: number | null): string {
  if (!bytes) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function StatusBadge({ status }: { status: ProjectFileWithStatus["vectorization_status"] }) {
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
      return (
        <Badge variant="outline" className="text-[10px] text-muted-foreground">
          Not vectorized
        </Badge>
      );
  }
}

export function DocumentContextPanel({
  projectId,
  selectedDocumentIds,
  onSelectionChange,
}: DocumentContextPanelProps) {
  const queryClient = useQueryClient();
  const [vectorizingIds, setVectorizingIds] = useState<Set<string>>(new Set());
  const [deleteTarget, setDeleteTarget] = useState<ProjectFileWithStatus | null>(null);
  const [isDeletingVec, setIsDeletingVec] = useState(false);

  // Fetch project files + their vectorization status
  const { data: files = [], isLoading } = useQuery({
    queryKey: ["project-files-vectorization", projectId],
    queryFn: async () => {
      // 1. Get all project files
      const { data: projectFiles, error: pfError } = await supabase
        .from("project_files")
        .select("id, file_name, file_type, file_size, created_at")
        .eq("project_id", projectId)
        .order("created_at", { ascending: false });

      if (pfError) throw pfError;
      if (!projectFiles?.length) return [];

      // 2. Get uploaded documents linked to these project files
      const { data: uploadedDocs } = await supabase
        .from("project_uploaded_documents")
        .select("id, extraction_status, extraction_error, metadata, page_count")
        .eq("project_id", projectId);

      // 3. Get chunk counts
      const { data: chunkCounts } = await supabase
        .from("project_document_chunks")
        .select("document_id")
        .eq("project_id", projectId);

      // Build a map: project_file_id -> uploaded doc
      const docByFileId = new Map<string, any>();
      for (const doc of uploadedDocs || []) {
        const pfId = (doc.metadata as any)?.project_file_id;
        if (pfId) docByFileId.set(pfId, doc);
      }

      // Count chunks per document_id
      const chunkCountMap = new Map<string, number>();
      for (const c of chunkCounts || []) {
        chunkCountMap.set(c.document_id, (chunkCountMap.get(c.document_id) || 0) + 1);
      }

      return projectFiles.map((pf): ProjectFileWithStatus => {
        const uploadedDoc = docByFileId.get(pf.id);
        let vectorization_status: ProjectFileWithStatus["vectorization_status"] = "none";
        if (uploadedDoc) {
          const s = uploadedDoc.extraction_status;
          if (s === "completed") vectorization_status = "completed";
          else if (s === "processing") vectorization_status = "processing";
          else if (s === "failed") vectorization_status = "failed";
          else vectorization_status = "pending";
        }
        return {
          id: pf.id,
          file_name: pf.file_name,
          file_type: pf.file_type,
          file_size: pf.file_size,
          created_at: pf.created_at,
          vectorization_status,
          uploaded_doc_id: uploadedDoc?.id || null,
          chunk_count: uploadedDoc ? chunkCountMap.get(uploadedDoc.id) || null : null,
          extraction_error: uploadedDoc?.extraction_error || null,
        };
      });
    },
    enabled: !!projectId,
    refetchInterval: (query) => {
      // Poll every 5s if any files are processing
      const data = query.state.data as ProjectFileWithStatus[] | undefined;
      if (data?.some((f) => f.vectorization_status === "processing")) return 5000;
      return false;
    },
  });

  const handleToggle = useCallback(
    (fileId: string) => {
      const file = files.find((f) => f.id === fileId);
      if (!file || file.vectorization_status !== "completed") return;
      const docId = file.uploaded_doc_id;
      if (!docId) return;

      if (selectedDocumentIds.includes(docId)) {
        onSelectionChange(selectedDocumentIds.filter((id) => id !== docId));
      } else {
        onSelectionChange([...selectedDocumentIds, docId]);
      }
    },
    [files, selectedDocumentIds, onSelectionChange]
  );

  const handleVectorize = useCallback(
    async (fileId: string) => {
      setVectorizingIds((prev) => new Set(prev).add(fileId));
      try {
        const res = await entityApi.call("vectorize-uploaded-document", "vectorizar", {
          project_file_id: fileId,
        });
        if (res.error) throw new Error(res.error);
        toast.success("Vectorization started");
        queryClient.invalidateQueries({ queryKey: ["project-files-vectorization", projectId] });
      } catch (err: any) {
        toast.error("Vectorization failed", { description: err.message });
      } finally {
        setVectorizingIds((prev) => {
          const next = new Set(prev);
          next.delete(fileId);
          return next;
        });
      }
    },
    [projectId, queryClient]
  );

  const handleDeleteVectorization = useCallback(async () => {
    if (!deleteTarget?.uploaded_doc_id) return;
    setIsDeletingVec(true);
    try {
      // Remove chunks first, then the uploaded document record
      await supabase
        .from("project_document_chunks")
        .delete()
        .eq("document_id", deleteTarget.uploaded_doc_id);

      await supabase
        .from("project_uploaded_documents")
        .delete()
        .eq("id", deleteTarget.uploaded_doc_id);

      // Remove from selection if selected
      if (selectedDocumentIds.includes(deleteTarget.uploaded_doc_id)) {
        onSelectionChange(selectedDocumentIds.filter((id) => id !== deleteTarget.uploaded_doc_id));
      }

      toast.success("Vectorization removed");
      queryClient.invalidateQueries({ queryKey: ["project-files-vectorization", projectId] });
    } catch (err: any) {
      toast.error("Failed to remove vectorization", { description: err.message });
    } finally {
      setIsDeletingVec(false);
      setDeleteTarget(null);
    }
  }, [deleteTarget, projectId, queryClient, selectedDocumentIds, onSelectionChange]);

  const selectAll = useCallback(() => {
    const allCompleted = files
      .filter((f) => f.vectorization_status === "completed" && f.uploaded_doc_id)
      .map((f) => f.uploaded_doc_id!);
    onSelectionChange(allCompleted);
  }, [files, onSelectionChange]);

  const deselectAll = useCallback(() => {
    onSelectionChange([]);
  }, [onSelectionChange]);

  const completedCount = files.filter((f) => f.vectorization_status === "completed").length;
  const selectedCount = selectedDocumentIds.length;

  return (
    <div className="flex flex-col h-full border-l border-border/30 bg-muted/10">
      {/* Header */}
      <div className="p-3 border-b border-border/30 space-y-2">
        <div className="flex items-center justify-between">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Document Context
          </h4>
          <Badge variant="secondary" className="text-[10px]">
            {selectedCount}/{completedCount}
          </Badge>
        </div>
        {completedCount > 0 && (
          <div className="flex gap-1">
            <Button variant="ghost" size="sm" className="h-6 text-[10px] px-2" onClick={selectAll}>
              Select All
            </Button>
            <Button variant="ghost" size="sm" className="h-6 text-[10px] px-2" onClick={deselectAll}>
              Deselect All
            </Button>
          </div>
        )}
      </div>

      {/* File List */}
      <ScrollArea className="flex-1">
        <div className="p-2 space-y-1">
          {isLoading ? (
            Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="h-14 rounded-lg bg-muted animate-pulse" />
            ))
          ) : files.length === 0 ? (
            <p className="text-xs text-muted-foreground text-center py-6 px-2">
              No files uploaded to this project yet.
            </p>
          ) : (
            files.map((file) => {
              const FileIcon = getFileIcon(file.file_type);
              const isCompleted = file.vectorization_status === "completed";
              const isSelected = file.uploaded_doc_id
                ? selectedDocumentIds.includes(file.uploaded_doc_id)
                : false;
              const isVectorizing = vectorizingIds.has(file.id);
              const isProcessing = file.vectorization_status === "processing" || isVectorizing;

              return (
                <div
                  key={file.id}
                  className={cn(
                    "group flex items-start gap-2 p-2 rounded-lg transition-colors cursor-default",
                    isSelected && "bg-primary/5 border border-primary/20",
                    !isSelected && "hover:bg-muted/50"
                  )}
                >
                  {/* Checkbox */}
                  <div className="pt-0.5">
                    <Checkbox
                      checked={isSelected}
                      disabled={!isCompleted}
                      onCheckedChange={() => handleToggle(file.id)}
                      className="h-3.5 w-3.5"
                    />
                  </div>

                  {/* File info */}
                  <div className="flex-1 min-w-0 space-y-0.5">
                    <div className="flex items-center gap-1.5">
                      <FileIcon className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                      <span className="text-xs font-medium truncate">{file.file_name}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusBadge status={file.vectorization_status} />
                      <span className="text-[10px] text-muted-foreground">
                        {formatFileSize(file.file_size)}
                      </span>
                      {file.chunk_count && (
                        <span className="text-[10px] text-muted-foreground">
                          {file.chunk_count} chunks
                        </span>
                      )}
                    </div>
                    {file.extraction_error && (
                      <p className="text-[10px] text-destructive truncate">{file.extraction_error}</p>
                    )}
                  </div>

                  {/* Actions */}
                  <div className="flex items-center gap-0.5 shrink-0">
                    {(file.vectorization_status === "none" || file.vectorization_status === "failed") && (
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-6 w-6"
                            disabled={isProcessing}
                            onClick={() => handleVectorize(file.id)}
                          >
                            {isProcessing ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : (
                              <Zap className="h-3 w-3" />
                            )}
                          </Button>
                        </TooltipTrigger>
                        <TooltipContent side="left">Vectorize for chat</TooltipContent>
                      </Tooltip>
                    )}
                    {isCompleted && (
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-6 w-6 text-muted-foreground hover:text-destructive"
                            onClick={() => setDeleteTarget(file)}
                          >
                            <Trash2 className="h-3 w-3" />
                          </Button>
                        </TooltipTrigger>
                        <TooltipContent side="left">Remove vectorization</TooltipContent>
                      </Tooltip>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </ScrollArea>

      {/* Delete confirmation */}
      <AlertDialog open={!!deleteTarget} onOpenChange={() => setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove Vectorization</AlertDialogTitle>
            <AlertDialogDescription>
              This will remove all vectorized data for "{deleteTarget?.file_name}". The original
              file will not be deleted. You can re-vectorize it later.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeletingVec}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={handleDeleteVectorization}
              disabled={isDeletingVec}
            >
              {isDeletingVec && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
              Remove
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
