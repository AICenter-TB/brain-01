import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';

export interface Notification {
  id: string;
  message_id: string;
  block_id: string;
  user_id: string;
  read_at: string | null;
  created_at: string;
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

      const { data: notificationsData, error } = await supabase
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

      if (error) throw error;

      // Buscar perfis dos usuários das mensagens
      const userIds = [...new Set(notificationsData?.map(n => (n.messages as any)?.user_id).filter(Boolean) || [])];
      
      const { data: profilesData } = await supabase
        .from('profiles')
        .select('id, display_name')
        .in('id', userIds);

      // Mapear perfis para notificações
      const notificationsWithProfiles = notificationsData?.map(notification => ({
        ...notification,
        messages: {
          ...(notification.messages as any),
          profiles: profilesData?.find(p => p.id === (notification.messages as any)?.user_id)
        }
      })) as any;

      setNotifications(notificationsWithProfiles || []);
      setUnreadCount(notificationsWithProfiles?.filter((n: any) => !n.read_at).length || 0);
    } catch (error: any) {
      console.error('Error loading notifications:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const markAsRead = async (notificationId: string) => {
    try {
      const { error } = await supabase
        .from('message_notifications')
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

      const { error } = await supabase
        .from('message_notifications')
        .update({ read_at: new Date().toISOString() })
        .eq('user_id', user.user.id)
        .is('read_at', null);

      if (error) throw error;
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

    // Realtime subscription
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
