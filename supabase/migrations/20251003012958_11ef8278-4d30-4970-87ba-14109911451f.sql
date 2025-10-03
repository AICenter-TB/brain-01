-- Criar tabela para documentos upados pelos usuários
CREATE TABLE IF NOT EXISTS public.project_uploaded_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  file_path TEXT NOT NULL,
  file_type TEXT NOT NULL,
  file_size BIGINT NOT NULL,
  content TEXT,
  embedding vector(1536),
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Habilitar RLS
ALTER TABLE public.project_uploaded_documents ENABLE ROW LEVEL SECURITY;

-- Políticas de RLS
CREATE POLICY "Usuários podem gerenciar documentos de seus projetos"
  ON public.project_uploaded_documents
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.projects
      WHERE projects.id = project_uploaded_documents.project_id
      AND projects.user_id = auth.uid()
    )
  );

-- Índice para busca vetorial
CREATE INDEX IF NOT EXISTS project_uploaded_documents_embedding_idx 
  ON public.project_uploaded_documents 
  USING ivfflat (embedding vector_cosine_ops)
  WITH (lists = 100);

-- Índice para project_id
CREATE INDEX IF NOT EXISTS project_uploaded_documents_project_id_idx 
  ON public.project_uploaded_documents(project_id);

-- Trigger para atualizar updated_at
CREATE TRIGGER update_project_uploaded_documents_updated_at
  BEFORE UPDATE ON public.project_uploaded_documents
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();