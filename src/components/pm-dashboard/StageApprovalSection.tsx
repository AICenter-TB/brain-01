import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { CheckCircle, XCircle, FileText, Loader2 } from 'lucide-react';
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

interface StageApprovalSectionProps {
  projectId: string;
}

export function StageApprovalSection({ projectId }: StageApprovalSectionProps) {
  const queryClient = useQueryClient();
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [viewingDocument, setViewingDocument] = useState<{ title: string; content: string } | null>(null);

  const { data: pendingRequests, isLoading } = useQuery({
    queryKey: ['stage-completion-requests', projectId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('stage_completion_requests')
        .select(`
          *,
          project_stages:stage_id(nome, descricao),
          agents:agent_id(name, icon, color),
          agent_documents:document_id(title, content)
        `)
        .eq('project_id', projectId)
        .eq('status', 'pending')
        .order('created_at', { ascending: false });

      if (error) throw error;
      return data;
    },
  });

  const approveMutation = useMutation({
    mutationFn: async (requestId: string) => {
      const request = pendingRequests?.find(r => r.id === requestId);
      if (!request) throw new Error('Request not found');

      const userId = (await supabase.auth.getUser()).data.user?.id;

      // Update request status
      const { error: requestError } = await supabase
        .from('stage_completion_requests')
        .update({
          status: 'approved',
          approved_by: userId,
          approved_at: new Date().toISOString(),
        })
        .eq('id', requestId);

      if (requestError) throw requestError;

      // Mark the project stage as completed
      if (request.stage_id) {
        const { error: stageError } = await supabase
          .from('project_stages')
          .update({
            status: 'completed',
            completed_at: new Date().toISOString(),
          })
          .eq('id', request.stage_id);

        if (stageError) {
          console.error('Error updating stage:', stageError);
        }
      }

      // Create approval response notification for the requester
      const { error: notifError } = await supabase
        .from('document_notifications')
        .insert({
          project_id: projectId,
          document_id: request.document_id,
          sender_id: userId!,
          recipient_id: request.requested_by,
          notification_type: 'approval_response',
          status: 'approved'
        });

      if (notifError) {
        console.error('Error creating notification:', notifError);
      }

      return requestId;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['stage-completion-requests', projectId] });
      queryClient.invalidateQueries({ queryKey: ['project-details', projectId] });
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      queryClient.invalidateQueries({ queryKey: ['projects'] }); // Atualiza lista de projetos para mostrar novo progresso
      toast.success('Stage approved successfully');
    },
    onError: (error) => {
      toast.error('Failed to approve: ' + error.message);
    },
  });

  const rejectMutation = useMutation({
    mutationFn: async ({ requestId, reason }: { requestId: string; reason: string }) => {
      const request = pendingRequests?.find(r => r.id === requestId);
      if (!request) throw new Error('Request not found');

      const userId = (await supabase.auth.getUser()).data.user?.id;

      const { error } = await supabase
        .from('stage_completion_requests')
        .update({
          status: 'rejected',
          approved_by: userId,
          approved_at: new Date().toISOString(),
          rejection_reason: reason,
        })
        .eq('id', requestId);

      if (error) throw error;

      // Create rejection notification for the requester
      const { error: notifError } = await supabase
        .from('document_notifications')
        .insert({
          project_id: projectId,
          document_id: request.document_id,
          sender_id: userId!,
          recipient_id: request.requested_by,
          notification_type: 'approval_response',
          status: 'rejected',
          rejection_reason: reason
        });

      if (notifError) {
        console.error('Error creating notification:', notifError);
      }

      return requestId;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['stage-completion-requests', projectId] });
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      toast.success('Stage rejected');
      setRejectingId(null);
      setRejectionReason('');
    },
    onError: (error) => {
      toast.error('Failed to reject: ' + error.message);
    },
  });

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-4">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!pendingRequests || pendingRequests.length === 0) {
    return (
      <div className="text-center py-8 text-muted-foreground">
        <CheckCircle className="h-12 w-12 mx-auto mb-2 opacity-50" />
        <p className="text-sm">No pending approvals</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {pendingRequests.map((request) => (
        <div key={request.id} className="border rounded-lg p-4 space-y-3">
          {/* Stage Info */}
          <div className="flex items-start justify-between">
            <div className="flex-1">
              <h4 className="font-medium">{request.project_stages?.nome}</h4>
              <p className="text-sm text-muted-foreground">
                {request.project_stages?.descricao?.substring(0, 100)}
                {request.project_stages?.descricao && request.project_stages.descricao.length > 100 ? '...' : ''}
              </p>
            </div>
            <Badge variant="outline" className="ml-2">
              Pending
            </Badge>
          </div>

          {/* Agent Info */}
          <div className="flex items-center gap-2 text-sm">
            <div 
              className="h-6 w-6 rounded-full flex items-center justify-center text-xs font-medium"
              style={{ backgroundColor: request.agents?.color || '#6366f1' }}
            >
              {request.agents?.name?.[0] || 'A'}
            </div>
            <span className="text-muted-foreground">Requested by {request.agents?.name}</span>
          </div>

          {/* Document Info */}
          {request.agent_documents && (
            <div className="flex items-center justify-between p-2 bg-muted rounded">
              <div className="flex items-center gap-2">
                <FileText className="h-4 w-4 text-muted-foreground" />
                <span className="text-sm font-medium">{request.agent_documents.title}</span>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setViewingDocument({
                  title: request.agent_documents.title,
                  content: request.agent_documents.content
                })}
              >
                View Document
              </Button>
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex gap-2 pt-2">
            <Button
              size="sm"
              onClick={() => approveMutation.mutate(request.id)}
              disabled={approveMutation.isPending}
              className="flex-1"
            >
              <CheckCircle className="h-4 w-4 mr-1" />
              Approve Stage
            </Button>
            
            <AlertDialog 
              open={rejectingId === request.id} 
              onOpenChange={(open) => !open && setRejectingId(null)}
            >
              <AlertDialogTrigger asChild>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setRejectingId(request.id)}
                  className="flex-1"
                >
                  <XCircle className="h-4 w-4 mr-1" />
                  Reject
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Reject Stage Completion</AlertDialogTitle>
                  <AlertDialogDescription>
                    Please provide a reason for rejecting this stage completion request.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <Textarea
                  placeholder="Reason for rejection..."
                  value={rejectionReason}
                  onChange={(e) => setRejectionReason(e.target.value)}
                  rows={4}
                />
                <AlertDialogFooter>
                  <AlertDialogCancel onClick={() => {
                    setRejectingId(null);
                    setRejectionReason('');
                  }}>
                    Cancel
                  </AlertDialogCancel>
                  <AlertDialogAction
                    onClick={() => {
                      if (!rejectionReason.trim()) {
                        toast.error('Please provide a rejection reason');
                        return;
                      }
                      rejectMutation.mutate({
                        requestId: request.id,
                        reason: rejectionReason,
                      });
                    }}
                    disabled={rejectMutation.isPending}
                  >
                    Reject
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        </div>
      ))}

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
        </DialogContent>
      </Dialog>
    </div>
  );
}
