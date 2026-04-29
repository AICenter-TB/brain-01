import { useState } from 'react';
import { useQueryClient, useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useSecureAuth } from '@/hooks/useSecureAuth';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { FileText, Upload, Loader2, Trash2 } from 'lucide-react';
import { format } from 'date-fns';
import { TokenManager, entityApi } from '@/lib/secureClient';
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

interface DocumentUploadProps {
  projectId: string;
}

interface UploadedDocument {
  id: string;
  title: string;
  file_path: string;
  file_type: string;
  file_size: number;
  created_at: string;
}

export function DocumentUpload({ projectId }: DocumentUploadProps) {
  const queryClient = useQueryClient();
  const { userId } = useSecureAuth();
  const { toast } = useToast();
  const [isUploading, setIsUploading] = useState(false);
  const [isVectorizing, setIsVectorizing] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [documentToDelete, setDocumentToDelete] = useState<UploadedDocument | null>(null);

  const { data: uploadedDocuments = [], isLoading, refetch: refetchDocuments } = useQuery({
    queryKey: ['uploaded-documents', projectId],
    queryFn: async () => {
      // Usar entityApi para buscar documentos (compatível com keyless)
      const { data, error } = await entityApi.documents.listUploadedDocuments(projectId);

      if (error) {
        console.error('Error fetching uploaded documents:', error);
        throw error;
      }

      // documents-api pode retornar { documents: [...] } ou array diretamente
      const docsArray = Array.isArray(data) 
        ? data 
        : ((data as any)?.documents || []);

      return docsArray as UploadedDocument[];
    },
    enabled: !!projectId,
  });

  const formatDate = (dateString: string) => {
    return format(new Date(dateString), "MMM dd, yyyy 'at' HH:mm");
  };

  const formatFileSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    if (!projectId || !userId) {
      toast({
        title: "Erro",
        description: "Projeto ou usuário não identificado",
        variant: "destructive",
      });
      return;
    }

    // Verificar tamanho máximo (10MB)
    if (file.size > 10 * 1024 * 1024) {
      toast({
        title: "Erro",
        description: "Arquivo muito grande. Máximo: 10MB",
        variant: "destructive",
      });
      return;
    }

    setIsUploading(true);

    try {
      const tokens = TokenManager.getTokens();
      if (!tokens) {
        throw new Error('Não autenticado');
      }

      // Converter arquivo para base64
      const arrayBuffer = await file.arrayBuffer();
      const base64 = btoa(
        new Uint8Array(arrayBuffer).reduce((data, byte) => data + String.fromCharCode(byte), '')
      );

      // Usar Edge Function para upload (compatível com keyless)
      const { data, error } = await supabase.functions.invoke('upload-document', {
        headers: {
          'x-opaque-token': tokens.opaqueToken,
          'x-csrf-token': tokens.csrfToken,
        },
        body: {
          action: 'upload',
          project_id: projectId,
          file_name: file.name,
          file_data: base64,
          file_type: file.type || 'text/plain',
          file_size: file.size,
        },
      });

      if (error) {
        console.error('Error uploading file:', error);
        throw error;
      }

      if (!data?.success) {
        throw new Error(data?.error || 'Erro desconhecido no upload');
      }

      // Vectorize the document through the keyless entity API so opaque-token auth is preserved.
      setIsVectorizing(true);
      toast({
        title: "Vectorizing document",
        description: "Please wait while we extract and index the content...",
      });
      try {
        await entityApi.call('vectorize-uploaded-document', 'vectorizar', {
          document_id: data.document_id,
        });
      } catch (vectorizeError) {
        console.warn('Error vectorizing document (non-blocking):', vectorizeError);
      } finally {
        setIsVectorizing(false);
      }

      toast({
        title: "Success",
        description: "File uploaded successfully!",
      });

      // Forçar refetch imediato da lista de documentos
      await refetchDocuments();
      queryClient.invalidateQueries({ queryKey: ['uploaded-documents', projectId] });
      queryClient.invalidateQueries({ queryKey: ['agent-documents', projectId] });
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

  const handleDeleteClick = (doc: UploadedDocument) => {
    setDocumentToDelete(doc);
    setDeleteDialogOpen(true);
  };

  const handleDeleteConfirm = async () => {
    if (!documentToDelete) return;

    try {
      // Deletar via Entity API (compatível com keyless)
      const { error } = await entityApi.documents.deleteUploadedDocument(documentToDelete.id);

      if (error) {
        throw error;
      }

      toast({
        title: "Success",
        description: "Document deleted successfully!",
      });

      await refetchDocuments();
      queryClient.invalidateQueries({ queryKey: ['uploaded-documents', projectId] });
      queryClient.invalidateQueries({ queryKey: ['agent-documents', projectId] });
    } catch (error: any) {
      console.error('Error deleting document:', error);
      toast({
        title: "Error",
        description: error.message || "Failed to delete document",
        variant: "destructive",
      });
    } finally {
      setDeleteDialogOpen(false);
      setDocumentToDelete(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* Upload Button */}
      <div>
        <input
          type="file"
          accept=".txt,.pdf,.doc,.docx"
          onChange={handleFileUpload}
          disabled={isUploading || isVectorizing}
          className="hidden"
          id="document-upload-section"
        />
        <label htmlFor="document-upload-section">
          <Button
            type="button"
            variant="outline"
            className="w-full"
            disabled={isUploading || isVectorizing}
            asChild
          >
            <span className="cursor-pointer">
              {isUploading ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Uploading...
                </>
              ) : isVectorizing ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Vectorizing document, please wait...
                </>
              ) : (
                <>
                  <Upload className="h-4 w-4 mr-2" />
                  Upload Document
                </>
              )}
            </span>
          </Button>
        </label>
        <p className="text-xs text-muted-foreground mt-2 text-center">
          Supported formats: .txt, .pdf, .doc, .docx
        </p>
      </div>

      {/* Uploaded Documents List */}
      {isLoading ? (
        <div className="text-center py-4">
          <Loader2 className="h-6 w-6 animate-spin mx-auto text-muted-foreground" />
          <p className="text-sm text-muted-foreground mt-2">Loading documents...</p>
        </div>
      ) : uploadedDocuments.length === 0 ? (
        <div className="text-center py-8 text-muted-foreground">
          <Upload className="h-12 w-12 mx-auto mb-3 opacity-50" />
          <p>No documents uploaded yet.</p>
          <p className="text-sm">Upload documents to use as context for agents.</p>
        </div>
      ) : (
        <div className="space-y-2">
          <h4 className="text-sm font-medium">Uploaded Documents ({uploadedDocuments.length})</h4>
          <div className="max-h-[400px] overflow-y-auto space-y-2 pr-2">
            {uploadedDocuments.map((doc) => (
              <div
                key={doc.id}
                className="flex items-center gap-3 p-3 border rounded-lg hover:bg-muted/50 transition-colors group"
              >
                <div className="w-10 h-10 bg-emerald-500/10 rounded-lg flex items-center justify-center shrink-0">
                  <FileText className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-medium text-sm truncate">{doc.title}</p>
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <span>{formatDate(doc.created_at)}</span>
                    <span>•</span>
                    <span>{formatFileSize(doc.file_size)}</span>
                  </div>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  className="opacity-0 group-hover:opacity-100 transition-opacity text-destructive hover:text-destructive hover:bg-destructive/10"
                  onClick={() => handleDeleteClick(doc)}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirmar Exclusão</AlertDialogTitle>
            <AlertDialogDescription>
              Tem certeza que deseja excluir o documento "{documentToDelete?.title}"? 
              Esta ação não pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteConfirm}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
