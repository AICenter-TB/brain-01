import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { entityApi } from "@/lib/secureClient";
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
  const [stats, setStats] = useState<DashboardStats>({ plansCreated: 0, contentsGenerated: 0, activeUsers: 0, hoursOperated: "0h" });
  const [isLoading, setIsLoading] = useState(true);

  const fetchNotifications = async () => {
    if (!userId) return;
    const { data } = await entityApi.marketing.listNotifications(10);
    if (data?.notifications) setNotifications(data.notifications);
  };

  const fetchDocuments = async () => {
    if (!userId) return;
    const { data } = await entityApi.marketing.listDocuments(50);
    if (data?.documents) setDocuments(data.documents);
  };

  const calculateStats = () => {
    setStats({
      plansCreated: plans.length,
      contentsGenerated: plans.filter(p => p.type === 'content').length * 10 + documents.length,
      activeUsers: 1,
      hoursOperated: `${Math.max(1, Math.floor(plans.length / 2))}h`
    });
  };

  const markNotificationAsRead = async (notificationId: string) => {
    if (!userId) return;
    const { error } = await entityApi.marketing.markNotificationAsRead(notificationId);
    if (!error) setNotifications(prev => prev.map(n => n.id === notificationId ? { ...n, read_at: new Date().toISOString() } : n));
  };

  const markAllNotificationsAsRead = async () => {
    if (!userId) return;
    const unreadIds = notifications.filter(n => !n.read_at).map(n => n.id);
    if (unreadIds.length === 0) return;
    const { error } = await entityApi.marketing.markAllNotificationsAsRead(unreadIds);
    if (!error) setNotifications(prev => prev.map(n => ({ ...n, read_at: new Date().toISOString() })));
  };

  const createNotification = async (title: string, description: string, type: string = 'info') => {
    if (!userId) return;
    const { error } = await entityApi.marketing.createNotification(title, description, type);
    if (!error) await fetchNotifications();
  };

  useEffect(() => {
    const loadData = async () => {
      setIsLoading(true);
      await Promise.all([fetchNotifications(), fetchDocuments()]);
      setIsLoading(false);
    };
    if (userId) loadData();
  }, [userId]);

  useEffect(() => { calculateStats(); }, [plans, documents]);

  useEffect(() => {
    if (!userId) return;
    const channel = supabase.channel('marketing_notifications_changes')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'marketing_notifications', filter: `user_id=eq.${userId}` },
        (payload) => setNotifications(prev => [payload.new as MarketingNotification, ...prev]))
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [userId]);

  return { notifications, documents, stats, plans, isLoading: isLoading || plansLoading, markNotificationAsRead, markAllNotificationsAsRead, createNotification, refetch: async () => { await Promise.all([fetchNotifications(), fetchDocuments()]); } };
}
