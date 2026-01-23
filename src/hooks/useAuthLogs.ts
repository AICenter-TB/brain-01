import { useQuery } from '@tanstack/react-query';
import { entityApi } from '@/lib/secureClient';

export interface AuthLog {
  id: string;
  user_id: string | null;
  email: string;
  event_type: 'login' | 'logout' | 'document_generated' | 'page_access';
  ip_address: string | null;
  user_agent: string | null;
  created_at: string;
}

export interface AuthLogsFilters {
  email?: string;
  eventType?: 'login' | 'logout' | 'document_generated' | 'page_access' | 'all';
  startDate?: Date;
  endDate?: Date;
}

/**
 * Hook para buscar logs de autenticação via Entity API (Keyless)
 */
export function useAuthLogs(filters: AuthLogsFilters = {}) {
  return useQuery({
    queryKey: ['auth-logs', filters],
    queryFn: async () => {
      // Preparar filtros para a API
      const apiFilters: Record<string, any> = {
        limit: 500,
      };
      
      if (filters.email) {
        apiFilters.email = filters.email;
      }
      
      if (filters.eventType && filters.eventType !== 'all') {
        apiFilters.event_type = filters.eventType;
      }
      
      if (filters.startDate) {
        apiFilters.start_date = filters.startDate.toISOString();
      }
      
      if (filters.endDate) {
        const endOfDay = new Date(filters.endDate);
        endOfDay.setHours(23, 59, 59, 999);
        apiFilters.end_date = endOfDay.toISOString();
      }
      
      const response = await entityApi.settings.listAuthLogs(apiFilters);
      
      if (response.error) {
        console.error('[useAuthLogs] Error fetching auth logs:', response.error);
        throw new Error(response.error.message);
      }
      
      // A API retorna { auth_logs: [...] }
      const logs = response.data?.auth_logs || [];
      console.log('[useAuthLogs] Logs fetched:', logs.length);
      return logs as AuthLog[];
    },
    staleTime: 30 * 1000, // 30 seconds
  });
}

/**
 * Função para registrar eventos de autenticação via Entity API (Keyless)
 */
export async function logAuthEvent(
  userId: string | null,
  email: string,
  eventType: 'login' | 'logout'
) {
  try {
    const response = await entityApi.settings.logAuthEvent(
      email,
      eventType,
      userId || undefined,
      navigator.userAgent
    );
    
    if (response.error) {
      console.error('[logAuthEvent] Error logging auth event:', response.error);
    }
  } catch (err) {
    console.error('[logAuthEvent] Error logging auth event:', err);
  }
}
