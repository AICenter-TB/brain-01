-- Create marketing_notifications table
CREATE TABLE public.marketing_notifications (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  title TEXT NOT NULL,
  description TEXT,
  notification_type TEXT NOT NULL DEFAULT 'info',
  read_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Create marketing_documents table for document repository
CREATE TABLE public.marketing_documents (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  title TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'general',
  file_path TEXT,
  file_type TEXT,
  file_size INTEGER,
  content TEXT,
  metadata JSONB,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Create document_center_folders table for the Central de Documentos
CREATE TABLE public.document_center_folders (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  parent_id UUID REFERENCES public.document_center_folders(id) ON DELETE CASCADE,
  industry TEXT,
  business_unit TEXT,
  created_by UUID,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Create document_center_files table
CREATE TABLE public.document_center_files (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  folder_id UUID REFERENCES public.document_center_folders(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  file_path TEXT NOT NULL,
  file_type TEXT,
  file_size INTEGER,
  industry TEXT,
  business_unit TEXT,
  modified_by TEXT,
  is_recent BOOLEAN DEFAULT false,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS on all tables
ALTER TABLE public.marketing_notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.marketing_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.document_center_folders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.document_center_files ENABLE ROW LEVEL SECURITY;

-- RLS policies for marketing_notifications
CREATE POLICY "Users can view their own notifications" 
ON public.marketing_notifications FOR SELECT 
USING (auth.uid() = user_id);

CREATE POLICY "Users can create their own notifications" 
ON public.marketing_notifications FOR INSERT 
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own notifications" 
ON public.marketing_notifications FOR UPDATE 
USING (auth.uid() = user_id);

CREATE POLICY "Users can delete their own notifications" 
ON public.marketing_notifications FOR DELETE 
USING (auth.uid() = user_id);

-- RLS policies for marketing_documents
CREATE POLICY "Authenticated users can view marketing documents" 
ON public.marketing_documents FOR SELECT 
USING (auth.uid() IS NOT NULL);

CREATE POLICY "Authenticated users can create marketing documents" 
ON public.marketing_documents FOR INSERT 
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own marketing documents" 
ON public.marketing_documents FOR UPDATE 
USING (auth.uid() = user_id);

CREATE POLICY "Users can delete their own marketing documents" 
ON public.marketing_documents FOR DELETE 
USING (auth.uid() = user_id);

-- RLS policies for document_center_folders (all authenticated users can access)
CREATE POLICY "Authenticated users can view folders" 
ON public.document_center_folders FOR SELECT 
USING (auth.uid() IS NOT NULL);

CREATE POLICY "Authenticated users can create folders" 
ON public.document_center_folders FOR INSERT 
WITH CHECK (auth.uid() IS NOT NULL);

CREATE POLICY "Authenticated users can update folders" 
ON public.document_center_folders FOR UPDATE 
USING (auth.uid() IS NOT NULL);

CREATE POLICY "Authenticated users can delete folders" 
ON public.document_center_folders FOR DELETE 
USING (auth.uid() IS NOT NULL);

-- RLS policies for document_center_files (all authenticated users can access)
CREATE POLICY "Authenticated users can view files" 
ON public.document_center_files FOR SELECT 
USING (auth.uid() IS NOT NULL);

CREATE POLICY "Authenticated users can create files" 
ON public.document_center_files FOR INSERT 
WITH CHECK (auth.uid() IS NOT NULL);

CREATE POLICY "Authenticated users can update files" 
ON public.document_center_files FOR UPDATE 
USING (auth.uid() IS NOT NULL);

CREATE POLICY "Authenticated users can delete files" 
ON public.document_center_files FOR DELETE 
USING (auth.uid() IS NOT NULL);

-- Create storage bucket for document center files
INSERT INTO storage.buckets (id, name, public) VALUES ('document-center', 'document-center', true)
ON CONFLICT (id) DO NOTHING;

-- Storage policies for document-center bucket
CREATE POLICY "Authenticated users can view document center files" 
ON storage.objects FOR SELECT 
USING (bucket_id = 'document-center' AND auth.uid() IS NOT NULL);

CREATE POLICY "Authenticated users can upload document center files" 
ON storage.objects FOR INSERT 
WITH CHECK (bucket_id = 'document-center' AND auth.uid() IS NOT NULL);

CREATE POLICY "Authenticated users can update document center files" 
ON storage.objects FOR UPDATE 
USING (bucket_id = 'document-center' AND auth.uid() IS NOT NULL);

CREATE POLICY "Authenticated users can delete document center files" 
ON storage.objects FOR DELETE 
USING (bucket_id = 'document-center' AND auth.uid() IS NOT NULL);

-- Insert sample data for document_center_folders
INSERT INTO public.document_center_folders (id, name, parent_id, industry, business_unit) VALUES
  ('a1b2c3d4-e5f6-7890-abcd-ef1234567890', 'Projetos Ativos', NULL, NULL, NULL),
  ('b2c3d4e5-f6a7-8901-bcde-f12345678901', 'Arquivos do Cliente', NULL, NULL, NULL),
  ('c3d4e5f6-a7b8-9012-cdef-123456789012', 'Documentação Técnica', NULL, NULL, NULL);

-- Trigger for updated_at
CREATE TRIGGER update_marketing_notifications_updated_at
  BEFORE UPDATE ON public.marketing_notifications
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_marketing_documents_updated_at
  BEFORE UPDATE ON public.marketing_documents
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_document_center_folders_updated_at
  BEFORE UPDATE ON public.document_center_folders
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_document_center_files_updated_at
  BEFORE UPDATE ON public.document_center_files
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();