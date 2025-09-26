-- Create documents table for agent-generated documents
CREATE TABLE public.agent_documents (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  project_id UUID NOT NULL,
  agent_id UUID NOT NULL,
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  file_url TEXT,
  document_type TEXT NOT NULL DEFAULT 'report',
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.agent_documents ENABLE ROW LEVEL SECURITY;

-- Create policies
CREATE POLICY "Users can manage documents for their projects" 
ON public.agent_documents 
FOR ALL 
USING (
  EXISTS (
    SELECT 1 FROM projects 
    WHERE projects.id = agent_documents.project_id 
    AND projects.user_id = auth.uid()
  )
);

-- Create trigger for updated_at
CREATE TRIGGER update_agent_documents_updated_at
  BEFORE UPDATE ON public.agent_documents
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

-- Create storage bucket for documents
INSERT INTO storage.buckets (id, name, public) 
VALUES ('agent-documents', 'agent-documents', true);

-- Create policies for storage bucket
CREATE POLICY "Documents are publicly accessible" 
ON storage.objects 
FOR SELECT 
USING (bucket_id = 'agent-documents');

CREATE POLICY "Users can upload documents for their projects" 
ON storage.objects 
FOR INSERT 
WITH CHECK (
  bucket_id = 'agent-documents' 
  AND EXISTS (
    SELECT 1 FROM projects 
    WHERE projects.id::text = (storage.foldername(name))[1] 
    AND projects.user_id = auth.uid()
  )
);

CREATE POLICY "Users can update their project documents" 
ON storage.objects 
FOR UPDATE 
USING (
  bucket_id = 'agent-documents' 
  AND EXISTS (
    SELECT 1 FROM projects 
    WHERE projects.id::text = (storage.foldername(name))[1] 
    AND projects.user_id = auth.uid()
  )
);

CREATE POLICY "Users can delete their project documents" 
ON storage.objects 
FOR DELETE 
USING (
  bucket_id = 'agent-documents' 
  AND EXISTS (
    SELECT 1 FROM projects 
    WHERE projects.id::text = (storage.foldername(name))[1] 
    AND projects.user_id = auth.uid()
  )
);