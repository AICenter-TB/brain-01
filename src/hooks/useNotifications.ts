import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { entityApi } from '@/lib/secureClient';
import { useToast } from '@/hooks/use-toast';

export interface Notification {
  id: string;
  type: 'message' | 'document';
  read_at: string | null;
  created_at: string;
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
      const { data, error } = await entityApi.notifications.listAll(20);
      
      if (error) throw new Error(error.message);
      
      const allNotifications = data?.notifications || [];
      setNotifications(allNotifications);
      setUnreadCount(data?.unreadCount || allNotifications.filter((n: Notification) => !n.read_at).length);
    } catch (error: any) {
      console.error('Error loading notifications:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const markAsRead = async (notificationId: string, type: 'message' | 'document') => {
    try {
      const { error } = await entityApi.notifications.markAsRead(notificationId, type);
      if (error) throw new Error(error.message);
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
      const { error } = await entityApi.notifications.markAllAsRead();
      if (error) throw new Error(error.message);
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

    // Realtime subscriptions (allowed in keyless architecture)
    const channel = supabase
      .channel('notifications-changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'message_notifications' }, () => loadNotifications())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'document_notifications' }, () => loadNotifications())
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  return { notifications, unreadCount, isLoading, markAsRead, markAllAsRead, refetch: loadNotifications };
};
