import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useSecureAuth } from './useSecureAuth';
import { toast } from 'sonner';

interface DocumentNotification {
  id: string;
  project_id: string;
  document_id: string;
  sender_id: string;
  recipient_id: string;
  notification_type: 'approval_request' | 'approval_response';
  status: 'pending' | 'approved' | 'rejected';
  rejection_reason: string | null;
  read_at: string | null;
  created_at: string;
  agent_documents: {
    title: string;
    content: string;
  };
  projects: {
    nome: string;
  };
  sender_profile: {
    display_name: string | null;
    email: string | null;
  };
}

export function useDocumentNotifications() {
  const { userId } = useSecureAuth();
  const [notifications, setNotifications] = useState<DocumentNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [isLoading, setIsLoading] = useState(true);

  const loadNotifications = async () => {
    if (!userId) return;

    try {
      const { data, error } = await supabase
        .from('document_notifications')
        .select(`
          *,
          agent_documents!inner(title, content),
          projects!inner(nome),
          sender_profile:profiles!document_notifications_sender_id_fkey(display_name, email)
        `)
        .eq('recipient_id', userId)
        .order('created_at', { ascending: false });

      if (error) throw error;

      setNotifications(data as any || []);
      setUnreadCount(data?.filter(n => !n.read_at).length || 0);
    } catch (error) {
      console.error('Error loading document notifications:', error);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadNotifications();

    // Set up realtime subscription
    const channel = supabase
      .channel('document-notifications')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'document_notifications',
          filter: `recipient_id=eq.${userId}`
        },
        () => {
          loadNotifications();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [userId]);

  const markAsRead = async (notificationId: string) => {
    try {
      const { error } = await supabase
        .from('document_notifications')
        .update({ read_at: new Date().toISOString() })
        .eq('id', notificationId);

      if (error) throw error;

      await loadNotifications();
    } catch (error) {
      console.error('Error marking notification as read:', error);
      toast.error('Failed to mark notification as read');
    }
  };

  const markAllAsRead = async () => {
    if (!userId) return;

    try {
      const { error } = await supabase
        .from('document_notifications')
        .update({ read_at: new Date().toISOString() })
        .eq('recipient_id', userId)
        .is('read_at', null);

      if (error) throw error;

      await loadNotifications();
      toast.success('All notifications marked as read');
    } catch (error) {
      console.error('Error marking all as read:', error);
      toast.error('Failed to mark all as read');
    }
  };

  const createApprovalRequestNotification = async (
    projectId: string,
    documentId: string,
    pmpoId: string
  ) => {
    if (!userId) return;

    try {
      const { error } = await supabase
        .from('document_notifications')
        .insert({
          project_id: projectId,
          document_id: documentId,
          sender_id: userId,
          recipient_id: pmpoId,
          notification_type: 'approval_request',
          status: 'pending'
        });

      if (error) throw error;
    } catch (error) {
      console.error('Error creating approval request notification:', error);
      throw error;
    }
  };

  const createApprovalResponseNotification = async (
    projectId: string,
    documentId: string,
    senderId: string,
    status: 'approved' | 'rejected',
    rejectionReason?: string
  ) => {
    if (!userId) return;

    try {
      const { error } = await supabase
        .from('document_notifications')
        .insert({
          project_id: projectId,
          document_id: documentId,
          sender_id: userId,
          recipient_id: senderId,
          notification_type: 'approval_response',
          status,
          rejection_reason: rejectionReason || null
        });

      if (error) throw error;
    } catch (error) {
      console.error('Error creating approval response notification:', error);
      throw error;
    }
  };

  return {
    notifications,
    unreadCount,
    isLoading,
    markAsRead,
    markAllAsRead,
    createApprovalRequestNotification,
    createApprovalResponseNotification,
    refresh: loadNotifications
  };
}
