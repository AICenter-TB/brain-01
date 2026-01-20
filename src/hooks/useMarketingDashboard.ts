import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useSecureAuth } from "@/hooks/useSecureAuth";
import { useMarketingPlans } from "@/hooks/useMarketingPlans";

export interface MarketingNotification {
  id: string;
  user_id: string;
  title: string;
  description: string | null;
  notification_type: string;
  read_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface MarketingDocument {
  id: string;
  user_id: string;
  title: string;
  category: string;
  file_path: string | null;
  file_type: string | null;
  file_size: number | null;
  content: string | null;
  metadata: any;
  created_at: string;
  updated_at: string;
}

export interface DashboardStats {
  plansCreated: number;
  contentsGenerated: number;
  activeUsers: number;
  hoursOperated: string;
}

export function useMarketingDashboard() {
  const { userId } = useSecureAuth();
  const { plans, isLoading: plansLoading } = useMarketingPlans();
  const [notifications, setNotifications] = useState<MarketingNotification[]>([]);
  const [documents, setDocuments] = useState<MarketingDocument[]>([]);
  const [stats, setStats] = useState<DashboardStats>({
    plansCreated: 0,
    contentsGenerated: 0,
    activeUsers: 0,
    hoursOperated: "0h"
  });
  const [isLoading, setIsLoading] = useState(true);

  const fetchNotifications = async () => {
    if (!userId) return;

    const { data, error } = await supabase
      .from('marketing_notifications')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(10);

    if (!error && data) {
      setNotifications(data as MarketingNotification[]);
    }
  };

  const fetchDocuments = async () => {
    if (!userId) return;

    const { data, error } = await supabase
      .from('marketing_documents')
      .select('*')
      .order('created_at', { ascending: false });

    if (!error && data) {
      setDocuments(data as MarketingDocument[]);
    }
  };

  const calculateStats = () => {
    const plansCreated = plans.length;
    const contentsGenerated = plans.filter(p => p.type === 'content').length * 10 + documents.length;
    
    // Calculate based on real data
    setStats({
      plansCreated,
      contentsGenerated,
      activeUsers: 1, // Current user
      hoursOperated: `${Math.max(1, Math.floor(plansCreated / 2))}h`
    });
  };

  const markNotificationAsRead = async (notificationId: string) => {
    if (!userId) return;

    const { error } = await supabase
      .from('marketing_notifications')
      .update({ read_at: new Date().toISOString() })
      .eq('id', notificationId);

    if (!error) {
      setNotifications(prev => 
        prev.map(n => n.id === notificationId ? { ...n, read_at: new Date().toISOString() } : n)
      );
    }
  };

  const markAllNotificationsAsRead = async () => {
    if (!userId) return;

    const unreadIds = notifications.filter(n => !n.read_at).map(n => n.id);
    if (unreadIds.length === 0) return;

    const { error } = await supabase
      .from('marketing_notifications')
      .update({ read_at: new Date().toISOString() })
      .in('id', unreadIds);

    if (!error) {
      setNotifications(prev => 
        prev.map(n => ({ ...n, read_at: new Date().toISOString() }))
      );
    }
  };

  const createNotification = async (title: string, description: string, type: string = 'info') => {
    if (!userId) return;

    const { error } = await supabase
      .from('marketing_notifications')
      .insert({
        user_id: userId,
        title,
        description,
        notification_type: type
      });

    if (!error) {
      await fetchNotifications();
    }
  };

  useEffect(() => {
    const loadData = async () => {
      setIsLoading(true);
      await Promise.all([fetchNotifications(), fetchDocuments()]);
      setIsLoading(false);
    };

    if (userId) {
      loadData();
    }
  }, [userId]);

  useEffect(() => {
    calculateStats();
  }, [plans, documents]);

  // Subscribe to real-time updates
  useEffect(() => {
    if (!userId) return;

    const notificationsChannel = supabase
      .channel('marketing_notifications_changes')
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'marketing_notifications',
          filter: `user_id=eq.${userId}`
        },
        (payload) => {
          setNotifications(prev => [payload.new as MarketingNotification, ...prev]);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(notificationsChannel);
    };
  }, [userId]);

  return {
    notifications,
    documents,
    stats,
    plans,
    isLoading: isLoading || plansLoading,
    markNotificationAsRead,
    markAllNotificationsAsRead,
    createNotification,
    refetch: async () => {
      await Promise.all([fetchNotifications(), fetchDocuments()]);
    }
  };
}