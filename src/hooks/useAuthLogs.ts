import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

export interface AuthLog {
  id: string;
  user_id: string | null;
  email: string;
  event_type: 'login' | 'logout';
  ip_address: string | null;
  user_agent: string | null;
  created_at: string;
}

export interface AuthLogsFilters {
  email?: string;
  eventType?: 'login' | 'logout' | 'all';
  startDate?: Date;
  endDate?: Date;
}

export function useAuthLogs(filters: AuthLogsFilters = {}) {
  return useQuery({
    queryKey: ['auth-logs', filters],
    queryFn: async () => {
      let query = supabase
        .from('auth_logs')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(500);

      if (filters.email) {
        query = query.ilike('email', `%${filters.email}%`);
      }

      if (filters.eventType && filters.eventType !== 'all') {
        query = query.eq('event_type', filters.eventType);
      }

      if (filters.startDate) {
        query = query.gte('created_at', filters.startDate.toISOString());
      }

      if (filters.endDate) {
        const endOfDay = new Date(filters.endDate);
        endOfDay.setHours(23, 59, 59, 999);
        query = query.lte('created_at', endOfDay.toISOString());
      }

      const { data, error } = await query;

      if (error) {
        console.error('Error fetching auth logs:', error);
        throw error;
      }

      return (data || []) as AuthLog[];
    },
    staleTime: 30 * 1000, // 30 seconds
  });
}

// Function to log auth events
export async function logAuthEvent(
  userId: string | null,
  email: string,
  eventType: 'login' | 'logout'
) {
  try {
    const { error } = await supabase.from('auth_logs').insert({
      user_id: userId,
      email,
      event_type: eventType,
      user_agent: navigator.userAgent,
    });

    if (error) {
      console.error('Error logging auth event:', error);
    }
  } catch (err) {
    console.error('Error logging auth event:', err);
  }
}
