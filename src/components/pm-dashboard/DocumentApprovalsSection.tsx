import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { CheckCircle, XCircle, FileText, Loader2, Download } from 'lucide-react';
import { toast } from 'sonner';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ScrollArea } from '@/components/ui/scroll-area';
import { FormattedText } from '@/components/FormattedText';

interface DocumentApprovalsSectionProps {
  projectId: string;
}

interface DocumentMetadata {
  file_url?: string;
  [key: string]: any;
}

export function DocumentApprovalsSection({ projectId }: DocumentApprovalsSectionProps) {
  const queryClient = useQueryClient();
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [viewingDocument, setViewingDocument] = useState<{ title: string; content: string; fileUrl?: string } | null>(null);

  const { data: pendingApprovals, isLoading } = useQuery({
    queryKey: ['document-approvals', projectId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('document_notifications')
        .select(`
          *,
          agent_documents!inner(
            id,
            title,
            content,
            metadata,
            agent_id,
            agents(name, icon, color)
          )
        `)
        .eq('project_id', projectId)
        .eq('notification_type', 'approval_request')
        .eq('status', 'pending')
        .order('created_at', { ascending: false });

      if (error) throw error;

      // Fetch sender profiles separately
      const senderIds = data?.map(d => d.sender_id).filter(Boolean) || [];
      let senderProfiles: Record<string, any> = {};
      
      if (senderIds.length > 0) {
        const { data: profiles } = await supabase
          .from('profiles')
          .select('id, display_name, email')
          .in('id', senderIds);
        
        if (profiles) {
          senderProfiles = Object.fromEntries(
            profiles.map(p => [p.id, p])
          );
        }
      }

      // Attach sender profiles to data
      const dataWithProfiles = data?.map(item => ({
        ...item,
        sender_profile: senderProfiles[item.sender_id] || null
      }));

      return dataWithProfiles || [];
    },
  });

  const approveMutation = useMutation({
    mutationFn: async (notificationId: string) => {
      const notification = pendingApprovals?.find(n => n.id === notificationId);
      if (!notification) throw new Error('Notification not found');

      const userId = (await supabase.auth.getUser()).data.user?.id;

      // Update notification status to approved
      const { error: notifError } = await supabase
        .from('document_notifications')
        .update({ 
          status: 'approved',
          read_at: new Date().toISOString()
        })
        .eq('id', notificationId);

      if (notifError) throw notifError;

      // Update document status
      const { error: docError } = await supabase
        .from('agent_documents')
        .update({ status: 'approved' })
        .eq('id', notification.document_id);

      if (docError) throw docError;

      // Create approval response notification
      const { error: responseError } = await supabase
        .from('document_notifications')
        .insert({
          project_id: projectId,
          document_id: notification.document_id,
          sender_id: userId!,
          recipient_id: notification.sender_id,
          notification_type: 'approval_response',
          status: 'approved'
        });

      if (responseError) {
        console.error('Error creating response notification:', responseError);
      }

      return notificationId;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['document-approvals', projectId] });
      queryClient.invalidateQueries({ queryKey: ['document-notifications'] });
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      toast.success('Documento aprovado com sucesso!');
    },
    onError: (error) => {
      toast.error('Erro ao aprovar documento: ' + error.message);
    },
  });

  const rejectMutation = useMutation({
    mutationFn: async ({ notificationId, reason }: { notificationId: string; reason: string }) => {
      const notification = pendingApprovals?.find(n => n.id === notificationId);
      if (!notification) throw new Error('Notification not found');

      const userId = (await supabase.auth.getUser()).data.user?.id;

      // Update notification status to rejected
      const { error: notifError } = await supabase
        .from('document_notifications')
        .update({ 
          status: 'rejected',
          rejection_reason: reason,
          read_at: new Date().toISOString()
        })
        .eq('id', notificationId);

      if (notifError) throw notifError;

      // Update document status
      const { error: docError } = await supabase
        .from('agent_documents')
        .update({ status: 'rejected' })
        .eq('id', notification.document_id);

      if (docError) throw docError;

      // Create rejection response notification
      const { error: responseError } = await supabase
        .from('document_notifications')
        .insert({
          project_id: projectId,
          document_id: notification.document_id,
          sender_id: userId!,
          recipient_id: notification.sender_id,
          notification_type: 'approval_response',
          status: 'rejected',
          rejection_reason: reason
        });

      if (responseError) {
        console.error('Error creating response notification:', responseError);
      }

      return notificationId;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['document-approvals', projectId] });
      queryClient.invalidateQueries({ queryKey: ['document-notifications'] });
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      toast.success('Documento rejeitado');
      setRejectingId(null);
      setRejectionReason('');
    },
    onError: (error) => {
      toast.error('Erro ao rejeitar documento: ' + error.message);
    },
  });

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-4">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!pendingApprovals || pendingApprovals.length === 0) {
    return (
      <div className="text-center py-8 text-muted-foreground">
        <CheckCircle className="h-12 w-12 mx-auto mb-2 opacity-50" />
        <p className="text-sm">Nenhum documento pendente de aprovação</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {pendingApprovals.map((approval) => {
        const document = approval.agent_documents;
        const agent = document?.agents;
        const metadata = document?.metadata as DocumentMetadata | null;
        const fileUrl = metadata?.file_url;

        return (
          <div key={approval.id} className="border rounded-lg p-4 space-y-3">
            {/* Document Info */}
            <div className="flex items-start justify-between">
              <div className="flex-1">
                <h4 className="font-medium">{document?.title}</h4>
                <p className="text-sm text-muted-foreground mt-1">
                  Enviado por {approval.sender_profile?.display_name || approval.sender_profile?.email}
                </p>
              </div>
              <Badge variant="outline">
                Pendente
              </Badge>
            </div>

            {/* Agent Info */}
            {agent && (
              <div className="flex items-center gap-2 text-sm">
                <div 
                  className="h-6 w-6 rounded-full flex items-center justify-center text-xs font-medium text-white"
                  style={{ backgroundColor: agent.color || '#6366f1' }}
                >
                  {agent.name?.[0] || 'A'}
                </div>
                <span className="text-muted-foreground">Gerado por {agent.name}</span>
              </div>
            )}

            {/* Document Preview */}
            <div className="flex items-center justify-between p-2 bg-muted rounded gap-2">
              <div className="flex items-center gap-2 min-w-0 flex-1">
                <FileText className="h-4 w-4 text-muted-foreground flex-shrink-0" />
                <span className="text-sm font-medium truncate">{document?.title}</span>
              </div>
              <div className="flex gap-1">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setViewingDocument({
                    title: document?.title || '',
                    content: document?.content || '',
                    fileUrl: fileUrl
                  })}
                >
                  Visualizar
                </Button>
                {fileUrl && (
                  <Button
                    variant="ghost"
                    size="sm"
                    asChild
                  >
                    <a href={fileUrl} target="_blank" rel="noopener noreferrer">
                      <Download className="h-4 w-4" />
                    </a>
                  </Button>
                )}
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex gap-2 pt-2">
              <Button
                size="sm"
                onClick={() => approveMutation.mutate(approval.id)}
                disabled={approveMutation.isPending}
                className="flex-1"
              >
                <CheckCircle className="h-4 w-4 mr-1" />
                Aprovar Documento
              </Button>
              
              <AlertDialog 
                open={rejectingId === approval.id} 
                onOpenChange={(open) => !open && setRejectingId(null)}
              >
                <AlertDialogTrigger asChild>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setRejectingId(approval.id)}
                    className="flex-1"
                  >
                    <XCircle className="h-4 w-4 mr-1" />
                    Rejeitar
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Rejeitar Documento</AlertDialogTitle>
                    <AlertDialogDescription>
                      Por favor, forneça um motivo para rejeitar este documento.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <Textarea
                    placeholder="Motivo da rejeição..."
                    value={rejectionReason}
                    onChange={(e) => setRejectionReason(e.target.value)}
                    rows={4}
                  />
                  <AlertDialogFooter>
                    <AlertDialogCancel onClick={() => {
                      setRejectingId(null);
                      setRejectionReason('');
                    }}>
                      Cancelar
                    </AlertDialogCancel>
                    <AlertDialogAction
                      onClick={() => {
                        if (!rejectionReason.trim()) {
                          toast.error('Por favor, forneça um motivo para a rejeição');
                          return;
                        }
                        rejectMutation.mutate({
                          notificationId: approval.id,
                          reason: rejectionReason,
                        });
                      }}
                      disabled={rejectMutation.isPending}
                    >
                      Rejeitar
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </div>
          </div>
        );
      })}

      {/* Document Viewer Dialog */}
      <Dialog open={!!viewingDocument} onOpenChange={() => setViewingDocument(null)}>
        <DialogContent className="max-w-4xl max-h-[80vh]">
          <DialogHeader>
            <DialogTitle>{viewingDocument?.title}</DialogTitle>
          </DialogHeader>
          <ScrollArea className="h-[60vh] pr-4">
            <FormattedText 
              text={viewingDocument?.content || ''} 
              className="px-2"
            />
          </ScrollArea>
          {viewingDocument?.fileUrl && (
            <div className="border-t pt-4">
              <Button asChild className="w-full">
                <a href={viewingDocument.fileUrl} target="_blank" rel="noopener noreferrer">
                  <Download className="h-4 w-4 mr-2" />
                  Baixar PDF
                </a>
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
