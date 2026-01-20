import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useSecureAuth } from "@/hooks/useSecureAuth";

export interface MarketingPlan {
  id: string;
  session_id: string;
  user_id: string;
  title: string;
  content: string;
  type: string;
  status: string;
  briefing_data?: any;
  created_at: string;
  updated_at: string;
}

export function useMarketingPlans() {
  const [plans, setPlans] = useState<MarketingPlan[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const { userId } = useSecureAuth();

  const fetchPlans = async () => {
    if (!userId) return;

    try {
      setIsLoading(true);
      const { data, error } = await supabase
        .from('marketing_plans')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) throw error;

      setPlans(data || []);
      setError(null);
    } catch (err: any) {
      setError(err.message);
      console.error('Error fetching marketing plans:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchPlans();

    // Subscribe to real-time updates
    const channel = supabase
      .channel('marketing_plans_changes')
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'marketing_plans'
        },
        (payload) => {
          console.log('New marketing plan saved:', payload);
          setPlans(prev => [payload.new as MarketingPlan, ...prev]);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [userId]);

  return {
    plans,
    isLoading,
    error,
    refetch: fetchPlans
  };
}