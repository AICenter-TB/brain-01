-- ============ client_brand_kits ============
CREATE TABLE public.client_brand_kits (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id UUID REFERENCES public.clients(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  primary_color TEXT,
  secondary_color TEXT,
  accent_color TEXT,
  font_heading TEXT,
  font_body TEXT,
  logo_url TEXT,
  reference_files JSONB NOT NULL DEFAULT '[]'::jsonb,
  design_prompt TEXT,
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.client_brand_kits ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated can view brand kits"
  ON public.client_brand_kits FOR SELECT
  TO authenticated USING (true);

CREATE POLICY "Admins or owner can insert brand kits"
  ON public.client_brand_kits FOR INSERT
  TO authenticated
  WITH CHECK (public.has_role(auth.uid(), 'admin'::app_role) OR auth.uid() = created_by);

CREATE POLICY "Admins or owner can update brand kits"
  ON public.client_brand_kits FOR UPDATE
  TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::app_role) OR auth.uid() = created_by);

CREATE POLICY "Admins or owner can delete brand kits"
  ON public.client_brand_kits FOR DELETE
  TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::app_role) OR auth.uid() = created_by);

CREATE TRIGGER trg_client_brand_kits_updated_at
  BEFORE UPDATE ON public.client_brand_kits
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE INDEX idx_client_brand_kits_client_id ON public.client_brand_kits(client_id);

-- ============ moda_chat_messages ============
CREATE TABLE public.moda_chat_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id UUID NOT NULL REFERENCES public.moda_slide_jobs(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('user','assistant','system')),
  content TEXT NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.moda_chat_messages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users view their own moda chat messages"
  ON public.moda_chat_messages FOR SELECT
  TO authenticated USING (auth.uid() = user_id);

CREATE POLICY "Users insert their own moda chat messages"
  ON public.moda_chat_messages FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users delete their own moda chat messages"
  ON public.moda_chat_messages FOR DELETE
  TO authenticated USING (auth.uid() = user_id);

CREATE INDEX idx_moda_chat_messages_job_id ON public.moda_chat_messages(job_id, created_at);