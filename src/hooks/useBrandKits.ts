import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

/**
 * Brand Kits — one per client. Stores colors / fonts / logo / reference files
 * and a free-form `design_prompt` that is forwarded to Moda when generating
 * slides for that client. Lets the Bakers reuse the client's visual identity
 * without writing a brief from scratch every time.
 */
export interface BrandKit {
  id: string;
  client_id: string | null;
  name: string;
  description: string | null;
  primary_color: string | null;
  secondary_color: string | null;
  accent_color: string | null;
  font_heading: string | null;
  font_body: string | null;
  logo_url: string | null;
  reference_files: Array<{ path: string; name: string }>;
  design_prompt: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export type BrandKitInput = Omit<BrandKit, 'id' | 'created_at' | 'updated_at' | 'created_by'>;

export function useBrandKits() {
  const qc = useQueryClient();

  const list = useQuery({
    queryKey: ['client-brand-kits'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('client_brand_kits')
        .select('*')
        .order('updated_at', { ascending: false });
      if (error) throw error;
      return (data || []) as unknown as BrandKit[];
    },
  });

  const create = useMutation({
    mutationFn: async (input: Partial<BrandKitInput> & { name: string }) => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('Not authenticated');
      const { data, error } = await supabase
        .from('client_brand_kits')
        .insert({ ...input, created_by: user.id, reference_files: input.reference_files ?? [] })
        .select('*').single();
      if (error) throw error;
      return data as unknown as BrandKit;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['client-brand-kits'] });
      toast.success('Brand kit created');
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const update = useMutation({
    mutationFn: async ({ id, ...patch }: Partial<BrandKitInput> & { id: string }) => {
      const { data, error } = await supabase
        .from('client_brand_kits')
        .update(patch).eq('id', id).select('*').single();
      if (error) throw error;
      return data as unknown as BrandKit;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['client-brand-kits'] });
      toast.success('Brand kit updated');
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('client_brand_kits').delete().eq('id', id);
      if (error) throw error;
      return id;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['client-brand-kits'] });
      toast.success('Brand kit deleted');
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return { kits: list.data || [], isLoading: list.isLoading, create, update, remove };
}

/**
 * Builds the design_prompt + attachment_paths Moda needs from a BrandKit.
 * Used by both Slides pages to apply the client's identity in one click.
 */
export function brandKitToModaConfig(kit: BrandKit) {
  const lines: string[] = [];
  lines.push(`Apply the brand identity for "${kit.name}".`);
  if (kit.primary_color) lines.push(`Primary color: ${kit.primary_color}.`);
  if (kit.secondary_color) lines.push(`Secondary color: ${kit.secondary_color}.`);
  if (kit.accent_color) lines.push(`Accent color: ${kit.accent_color}.`);
  if (kit.font_heading) lines.push(`Heading font: ${kit.font_heading}.`);
  if (kit.font_body) lines.push(`Body font: ${kit.font_body}.`);
  if (kit.logo_url) lines.push(`Logo (use prominently): ${kit.logo_url}.`);
  if (kit.design_prompt) lines.push('', kit.design_prompt);
  return {
    design_prompt: lines.join('\n'),
    attachment_paths: (kit.reference_files || []).map(f => f.path),
  };
}
