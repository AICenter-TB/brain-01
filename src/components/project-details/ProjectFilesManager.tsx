import { useState, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { entityApi } from "@/lib/secureClient";
import { useSecureAuth } from "@/hooks/useSecureAuth";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination";
import { format } from "date-fns";
import {
  Upload, FileText, Trash2, Loader2, Download,
  File, Image, FileSpreadsheet, Paperclip, Filter
} from "lucide-react";
import type { ProjectDeliverable } from "@/hooks/useProjectDetails";

interface ProjectFile {
  id: string;
  project_id: string;
  deliverable_id: string | null;
  task_id: string | null;
  file_name: string;
  file_url: string;
  file_path: string;
  file_type: string | null;
  file_size: number;
  description: string | null;
  uploaded_by: string;
  created_at: string;
}

interface ProjectFilesManagerProps {
  projectId: string;
  deliverables: ProjectDeliverable[];
  deliverableId?: string;
}

const PAGE_SIZE = 10;

const FILE_ICONS: Record<string, typeof FileText> = {
  'application/pdf': FileText,
  'image/': Image,
  'text/': File,
  'application/vnd': FileSpreadsheet,
};

function getFileIcon(type: string | null) {
  if (!type) return Paperclip;
  for (const [key, Icon] of Object.entries(FILE_ICONS)) {
    if (type.startsWith(key)) return Icon;
  }
  return Paperclip;
}

function formatFileSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function ProjectFilesManager({ projectId, deliverables, deliverableId }: ProjectFilesManagerProps) {
  const { userId } = useSecureAuth();
  const { toast } = useToast();

  const [isUploading, setIsUploading] = useState(false);
  const [uploadDialogOpen, setUploadDialogOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [fileToDelete, setFileToDelete] = useState<ProjectFile | null>(null);
  const [filterDeliverable, setFilterDeliverable] = useState<string>(deliverableId || "all");
  const [currentPage, setCurrentPage] = useState(1);

  // Upload form state
  const [uploadDescription, setUploadDescription] = useState("");
  const [uploadDeliverableId, setUploadDeliverableId] = useState<string>(deliverableId || "none");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);

  const queryKey = ['project-files', projectId, filterDeliverable];

  const { data: files = [], isLoading, refetch } = useQuery({
    queryKey,
    queryFn: async () => {
      const filters: Record<string, string> = {};
      if (filterDeliverable && filterDeliverable !== "all") {
        filters.deliverable_id = filterDeliverable;
      }
      const { data, error } = await entityApi.projectFiles.list(projectId, filters);
      if (error) throw error;
      const filesArray = Array.isArray(data)
        ? data
        : ((data as any)?.files || []);
      return filesArray as ProjectFile[];
    },
    enabled: !!projectId,
    staleTime: 3 * 60 * 1000, // 3 min cache
  });

  // Paginação client-side
  const totalPages = Math.max(1, Math.ceil(files.length / PAGE_SIZE));
  const paginatedFiles = useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE;
    return files.slice(start, start + PAGE_SIZE);
  }, [files, currentPage]);

  // Reset page when filter changes
  const handleFilterChange = (value: string) => {
    setFilterDeliverable(value);
    setCurrentPage(1);
  };

  const handleFileSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      toast({ title: "Erro", description: "Arquivo muito grande. Máximo: 10MB", variant: "destructive" });
      return;
    }
    setSelectedFile(file);
    setUploadDialogOpen(true);
    event.target.value = "";
  };

  const handleUploadConfirm = async () => {
    if (!selectedFile || !userId) return;
    setIsUploading(true);
    try {
      const arrayBuffer = await selectedFile.arrayBuffer();
      const base64 = btoa(
        new Uint8Array(arrayBuffer).reduce((data, byte) => data + String.fromCharCode(byte), "")
      );
      const { error } = await entityApi.projectFiles.upload({
        project_id: projectId,
        file_name: selectedFile.name,
        file_data: base64,
        file_type: selectedFile.type || "application/octet-stream",
        file_size: selectedFile.size,
        description: uploadDescription || null,
        deliverable_id: uploadDeliverableId !== "none" ? uploadDeliverableId : null,
      });
      if (error) throw error;
      toast({ title: "Sucesso", description: "Arquivo enviado com sucesso!" });
      setUploadDialogOpen(false);
      setSelectedFile(null);
      setUploadDescription("");
      setUploadDeliverableId(deliverableId || "none");
      await refetch();
    } catch (error: any) {
      toast({ title: "Erro no Upload", description: error.message || "Erro ao enviar arquivo", variant: "destructive" });
    } finally {
      setIsUploading(false);
    }
  };

  const handleDeleteClick = (file: ProjectFile) => {
    setFileToDelete(file);
    setDeleteDialogOpen(true);
  };

  const [isDeleting, setIsDeleting] = useState(false);
  const handleDeleteConfirm = async () => {
    if (!fileToDelete || isDeleting) return;
    setIsDeleting(true);
    try {
      const { error } = await entityApi.projectFiles.delete(fileToDelete.id);
      if (error) throw error;
      toast({ title: "Sucesso", description: "Arquivo deletado com sucesso!" });
      await refetch();
    } catch (error: any) {
      toast({ title: "Erro", description: error.message || "Erro ao deletar", variant: "destructive" });
    } finally {
      setDeleteDialogOpen(false);
      setFileToDelete(null);
      setIsDeleting(false);
    }
  };

  const getDeliverableName = (id: string | null) => {
    if (!id) return null;
    return deliverables.find(d => d.id === id)?.name || null;
  };

  return (
    <div className="space-y-4">
      {/* Header with upload + filter */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2">
          <Filter className="h-4 w-4 text-muted-foreground" />
          <Select value={filterDeliverable} onValueChange={handleFilterChange}>
            <SelectTrigger className="w-[200px] h-9 text-xs">
              <SelectValue placeholder="All files" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All files</SelectItem>
              {deliverables.map(d => (
                <SelectItem key={d.id} value={d.id}>{d.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          {files.length > 0 && (
            <span className="text-xs text-muted-foreground">{files.length} file(s)</span>
          )}
        </div>

        <div>
          <input type="file" onChange={handleFileSelect} className="hidden" id="project-files-upload" />
          <label htmlFor="project-files-upload">
            <Button type="button" variant="default" size="sm" className="gap-2" asChild>
              <span className="cursor-pointer">
                <Upload className="h-4 w-4" /> Upload File
              </span>
            </Button>
          </label>
        </div>
      </div>

      {/* File List */}
      {isLoading ? (
        <div className="text-center py-8">
          <Loader2 className="h-6 w-6 animate-spin mx-auto text-muted-foreground" />
          <p className="text-sm text-muted-foreground mt-2">Loading files...</p>
        </div>
      ) : files.length === 0 ? (
        <div className="text-center py-10 text-muted-foreground border border-dashed rounded-xl">
          <Upload className="h-10 w-10 mx-auto mb-3 opacity-50" />
          <p className="font-medium">No files uploaded yet</p>
          <p className="text-sm">Upload files to keep everything organized.</p>
        </div>
      ) : (
        <>
          <div className="space-y-2">
            {paginatedFiles.map((file) => {
              const IconComp = getFileIcon(file.file_type);
              const delivName = getDeliverableName(file.deliverable_id);
              return (
                <div
                  key={file.id}
                  className="flex items-center gap-3 p-3 border rounded-lg hover:bg-muted/50 transition-colors group"
                >
                  <div className="w-10 h-10 bg-primary/10 rounded-lg flex items-center justify-center shrink-0">
                    <IconComp className="h-5 w-5 text-primary" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-medium text-sm truncate">{file.file_name}</p>
                    <div className="flex items-center gap-2 text-xs text-muted-foreground flex-wrap">
                      <span>{format(new Date(file.created_at), "MMM dd, yyyy")}</span>
                      <span>•</span>
                      <span>{formatFileSize(file.file_size)}</span>
                      {file.file_type && (
                        <>
                          <span>•</span>
                          <span className="uppercase">{file.file_type.split('/').pop()}</span>
                        </>
                      )}
                    </div>
                    {(file.description || delivName) && (
                      <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                        {file.description && (
                          <span className="text-[11px] text-muted-foreground line-clamp-1">{file.description}</span>
                        )}
                        {delivName && (
                          <Badge variant="secondary" className="text-[9px] h-4">{delivName}</Badge>
                        )}
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                    <Button variant="ghost" size="sm" className="h-8 w-8 p-0"
                      onClick={() => window.open(file.file_url, '_blank')} aria-label="Download file">
                      <Download className="h-4 w-4" />
                    </Button>
                    <Button variant="ghost" size="sm"
                      className="h-8 w-8 p-0 text-destructive hover:text-destructive hover:bg-destructive/10"
                      onClick={() => handleDeleteClick(file)} aria-label="Delete file">
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <Pagination>
              <PaginationContent>
                <PaginationItem>
                  <PaginationPrevious
                    onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                    className={currentPage === 1 ? "pointer-events-none opacity-50" : "cursor-pointer"}
                  />
                </PaginationItem>
                {Array.from({ length: totalPages }, (_, i) => i + 1).map(page => (
                  <PaginationItem key={page}>
                    <PaginationLink
                      isActive={page === currentPage}
                      onClick={() => setCurrentPage(page)}
                      className="cursor-pointer"
                    >
                      {page}
                    </PaginationLink>
                  </PaginationItem>
                ))}
                <PaginationItem>
                  <PaginationNext
                    onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                    className={currentPage === totalPages ? "pointer-events-none opacity-50" : "cursor-pointer"}
                  />
                </PaginationItem>
              </PaginationContent>
            </Pagination>
          )}
        </>
      )}

      {/* Upload Dialog */}
      <Dialog open={uploadDialogOpen} onOpenChange={(open) => {
        if (!open) { setUploadDialogOpen(false); setSelectedFile(null); setUploadDescription(""); }
      }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader><DialogTitle>Upload File</DialogTitle></DialogHeader>
          <div className="space-y-4">
            {selectedFile && (
              <div className="flex items-center gap-3 p-3 bg-muted/50 rounded-lg">
                <FileText className="h-5 w-5 text-primary shrink-0" />
                <div className="min-w-0">
                  <p className="text-sm font-medium truncate">{selectedFile.name}</p>
                  <p className="text-xs text-muted-foreground">{formatFileSize(selectedFile.size)}</p>
                </div>
              </div>
            )}
            <div className="space-y-2">
              <label className="text-sm font-medium">Description (optional)</label>
              <Textarea value={uploadDescription} onChange={(e) => setUploadDescription(e.target.value)}
                placeholder="Brief description of this file..." rows={2} />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Associate with Deliverable</label>
              <Select value={uploadDeliverableId} onValueChange={setUploadDeliverableId}>
                <SelectTrigger><SelectValue placeholder="No association" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">General (no deliverable)</SelectItem>
                  {deliverables.map(d => (
                    <SelectItem key={d.id} value={d.id}>{d.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setUploadDialogOpen(false)} disabled={isUploading}>Cancel</Button>
            <Button onClick={handleUploadConfirm} disabled={isUploading}>
              {isUploading ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" /> Uploading...</> : <><Upload className="h-4 w-4 mr-2" /> Upload</>}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation */}
      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirmar Exclusão</AlertDialogTitle>
            <AlertDialogDescription>
              Tem certeza que deseja excluir o arquivo &quot;{fileToDelete?.file_name}&quot;?
              Esta ação não pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={handleDeleteConfirm}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
