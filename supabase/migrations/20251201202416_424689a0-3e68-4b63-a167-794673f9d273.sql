-- Add PM/PO field to projects table
ALTER TABLE public.projects 
ADD COLUMN pm_po_id uuid REFERENCES auth.users(id);

-- Create document_notifications table for document approval notifications
CREATE TABLE public.document_notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  document_id uuid NOT NULL REFERENCES public.agent_documents(id) ON DELETE CASCADE,
  sender_id uuid NOT NULL,
  recipient_id uuid NOT NULL,
  notification_type text NOT NULL CHECK (notification_type IN ('approval_request', 'approval_response')),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  rejection_reason text,
  read_at timestamp with time zone,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL
);

-- Enable RLS
ALTER TABLE public.document_notifications ENABLE ROW LEVEL SECURITY;

-- RLS Policies for document_notifications
CREATE POLICY "Users can view their own document notifications"
ON public.document_notifications
FOR SELECT
USING (auth.uid() = recipient_id OR auth.uid() = sender_id);

CREATE POLICY "Users can create document notifications"
ON public.document_notifications
FOR INSERT
WITH CHECK (auth.uid() = sender_id);

CREATE POLICY "Recipients can update their notifications"
ON public.document_notifications
FOR UPDATE
USING (auth.uid() = recipient_id);

CREATE POLICY "Admins can manage all document notifications"
ON public.document_notifications
FOR ALL
USING (has_role(auth.uid(), 'admin'::app_role));

-- Create index for better performance
CREATE INDEX idx_document_notifications_recipient ON public.document_notifications(recipient_id, read_at);
CREATE INDEX idx_document_notifications_project ON public.document_notifications(project_id);

-- Add trigger for updated_at
CREATE TRIGGER update_document_notifications_updated_at
BEFORE UPDATE ON public.document_notifications
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();