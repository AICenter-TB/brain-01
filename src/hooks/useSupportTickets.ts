import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { entityApi } from '@/lib/secureClient';
import type { NewTicketInput } from '@/lib/validation/supportSchemas';

export interface SupportTicket {
  id: string;
  ticket_code: string;
  user_id: string;
  user_name: string;
  user_email: string;
  type: string;
  project_id: string | null;
  project_name: string | null;
  title: string;
  description: string;
  page_module: string;
  priority: string;
  status: string;
  responsible_id: string | null;
  responsible_name: string | null;
  attachments: Array<{ name: string; path: string; size: number; type: string; url?: string }>;
  created_at: string;
  updated_at: string;
}

export function useSupportTickets(search = '') {
  return useQuery({
    queryKey: ['support-tickets', search],
    queryFn: async () => {
      const { data, error } = await entityApi.call<{ tickets: SupportTicket[] }>(
        'support-tickets-api',
        'listar',
        { onlyMine: true, search },
      );
      if (error) throw new Error(error.message);
      return data?.tickets ?? [];
    },
    staleTime: 30 * 1000,
  });
}

export function useCreateSupportTicket() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: NewTicketInput) => {
      const { data, error } = await entityApi.call<{ ticket: SupportTicket }>(
        'support-tickets-api',
        'criar',
        input,
      );
      if (error) throw new Error(error.message);
      return data?.ticket;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['support-tickets'] });
    },
  });
}
