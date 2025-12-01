import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';

export interface Notification {
  id: string;
  type: 'message' | 'document';
  read_at: string | null;
  created_at: string;
  
  // Message notification fields
  message_id?: string;
  block_id?: string;
  user_id?: string;
  messages?: {
    content: string;
    profiles?: {
      display_name: string;
    };
  };
  message_blocks?: {
    name: string;
    color: string;
  };
  
  // Document notification fields
  project_id?: string;
  document_id?: string;
  sender_id?: string;
  recipient_id?: string;
  notification_type?: string;
  status?: string;
  rejection_reason?: string;
  agent_documents?: {
    title: string;
    content: string;
    agents?: {
      name: string;
      color: string;
    };
  };
  projects?: {
    nome: string;
  };
  sender_profile?: {
    display_name: string;
    email: string;
  };
}

export const useNotifications = () => {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const { toast } = useToast();

  const loadNotifications = async () => {
    try {
      const { data: user } = await supabase.auth.getUser();
      if (!user.user) return;

      // Fetch message notifications
      const { data: messageNotifications, error: msgError } = await supabase
        .from('message_notifications')
        .select(`
          *,
          messages (
            content,
            user_id
          ),
          message_blocks (
            name,
            color
          )
        `)
        .eq('user_id', user.user.id)
        .order('created_at', { ascending: false })
        .limit(20);

      if (msgError) throw msgError;

      // Fetch document notifications (both requests and responses)
      const { data: documentNotifications, error: docError } = await supabase
        .from('document_notifications')
        .select(`
          *,
          agent_documents (
            title,
            content,
            agents (
              name,
              color
            )
          ),
          projects (
            nome
          )
        `)
        .eq('recipient_id', user.user.id)
        .order('created_at', { ascending: false })
        .limit(20);

      if (docError) throw docError;

      // Get profiles for message senders
      const messageUserIds = [...new Set(messageNotifications?.map(n => (n.messages as any)?.user_id).filter(Boolean) || [])];
      const documentSenderIds = [...new Set(documentNotifications?.map(n => n.sender_id).filter(Boolean) || [])];
      const allUserIds = [...new Set([...messageUserIds, ...documentSenderIds])];
      
      let profilesData: any[] = [];
      if (allUserIds.length > 0) {
        const { data } = await supabase
          .from('profiles')
          .select('id, display_name, email')
          .in('id', allUserIds);
        profilesData = data || [];
      }

      // Map message notifications
      const mappedMessageNotifications: Notification[] = messageNotifications?.map(n => ({
        ...n,
        type: 'message' as const,
        messages: {
          ...(n.messages as any),
          profiles: profilesData.find(p => p.id === (n.messages as any)?.user_id)
        }
      })) || [];

      // Map document notifications
      const mappedDocumentNotifications: Notification[] = documentNotifications?.map(n => ({
        ...n,
        type: 'document' as const,
        sender_profile: profilesData.find(p => p.id === n.sender_id)
      })) || [];

      // Combine and sort all notifications by created_at
      const allNotifications = [...mappedMessageNotifications, ...mappedDocumentNotifications]
        .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
        .slice(0, 20);

      setNotifications(allNotifications);
      setUnreadCount(allNotifications.filter(n => !n.read_at).length);
    } catch (error: any) {
      console.error('Error loading notifications:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const markAsRead = async (notificationId: string, type: 'message' | 'document') => {
    try {
      const table = type === 'message' ? 'message_notifications' : 'document_notifications';
      const { error } = await supabase
        .from(table)
        .update({ read_at: new Date().toISOString() })
        .eq('id', notificationId);

      if (error) throw error;
      await loadNotifications();
    } catch (error: any) {
      toast({
        title: 'Erro ao marcar como lida',
        description: error.message,
        variant: 'destructive'
      });
    }
  };

  const markAllAsRead = async () => {
    try {
      const { data: user } = await supabase.auth.getUser();
      if (!user.user) return;

      // Mark all message notifications as read
      const { error: msgError } = await supabase
        .from('message_notifications')
        .update({ read_at: new Date().toISOString() })
        .eq('user_id', user.user.id)
        .is('read_at', null);

      if (msgError) throw msgError;

      // Mark all document notifications as read
      const { error: docError } = await supabase
        .from('document_notifications')
        .update({ read_at: new Date().toISOString() })
        .eq('recipient_id', user.user.id)
        .is('read_at', null);

      if (docError) throw docError;

      await loadNotifications();
    } catch (error: any) {
      toast({
        title: 'Erro ao marcar todas como lidas',
        description: error.message,
        variant: 'destructive'
      });
    }
  };

  useEffect(() => {
    loadNotifications();

    // Realtime subscriptions for both tables
    const channel = supabase
      .channel('notifications-changes')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'message_notifications'
        },
        () => {
          loadNotifications();
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'document_notifications'
        },
        () => {
          loadNotifications();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  return {
    notifications,
    unreadCount,
    isLoading,
    markAsRead,
    markAllAsRead,
    refetch: loadNotifications
  };
};
