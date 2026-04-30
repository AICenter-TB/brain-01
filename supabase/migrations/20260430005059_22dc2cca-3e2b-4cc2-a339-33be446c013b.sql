
-- Sequence for human-friendly ticket codes
CREATE SEQUENCE IF NOT EXISTS public.support_tickets_code_seq START 1;

-- Main table
CREATE TABLE public.support_tickets (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_code     text NOT NULL UNIQUE,
  user_id         uuid NOT NULL,
  user_name       text NOT NULL,
  user_email      text NOT NULL,
  type            text NOT NULL CHECK (type IN ('critical','bug','question','ai_agent_request','other')),
  project_id      uuid NULL,
  title           text NOT NULL,
  description     text NOT NULL,
  page_module     text NOT NULL,
  priority        text NOT NULL DEFAULT 'medium' CHECK (priority IN ('low','medium','high')),
  status          text NOT NULL DEFAULT 'open' CHECK (status IN ('open','review','closed')),
  responsible_id  uuid NULL,
  attachments     jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now()
);

-- Auto-generate ticket_code
CREATE OR REPLACE FUNCTION public.set_support_ticket_code()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.ticket_code IS NULL OR NEW.ticket_code = '' THEN
    NEW.ticket_code := 'TKT-' || LPAD(nextval('public.support_tickets_code_seq')::text, 6, '0');
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_support_tickets_code
BEFORE INSERT ON public.support_tickets
FOR EACH ROW EXECUTE FUNCTION public.set_support_ticket_code();

CREATE TRIGGER trg_support_tickets_updated_at
BEFORE UPDATE ON public.support_tickets
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE INDEX idx_support_tickets_user_id ON public.support_tickets(user_id);
CREATE INDEX idx_support_tickets_status ON public.support_tickets(status);
CREATE INDEX idx_support_tickets_created_at ON public.support_tickets(created_at DESC);

-- RLS
ALTER TABLE public.support_tickets ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own tickets"
ON public.support_tickets FOR SELECT
USING (auth.uid() = user_id OR has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Users can create their own tickets"
ON public.support_tickets FOR INSERT
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own tickets"
ON public.support_tickets FOR UPDATE
USING (auth.uid() = user_id OR has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Admins can delete tickets"
ON public.support_tickets FOR DELETE
USING (has_role(auth.uid(), 'admin'::app_role));

-- Storage bucket for attachments
INSERT INTO storage.buckets (id, name, public)
VALUES ('support-attachments', 'support-attachments', true)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "Anyone can view support attachments"
ON storage.objects FOR SELECT
USING (bucket_id = 'support-attachments');

CREATE POLICY "Authenticated users can upload support attachments"
ON storage.objects FOR INSERT
WITH CHECK (bucket_id = 'support-attachments' AND auth.uid() IS NOT NULL);

CREATE POLICY "Users can update their own support attachments"
ON storage.objects FOR UPDATE
USING (bucket_id = 'support-attachments' AND auth.uid()::text = (storage.foldername(name))[1]);

CREATE POLICY "Users can delete their own support attachments"
ON storage.objects FOR DELETE
USING (bucket_id = 'support-attachments' AND auth.uid()::text = (storage.foldername(name))[1]);
