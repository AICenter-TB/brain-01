
-- Table for user-level vectorized documents (standalone chat context)
CREATE TABLE public.user_vectorized_documents (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  file_name TEXT NOT NULL,
  file_type TEXT,
  file_size BIGINT,
  storage_path TEXT,
  extraction_status TEXT NOT NULL DEFAULT 'pending' CHECK (extraction_status IN ('pending', 'processing', 'completed', 'failed')),
  extraction_error TEXT,
  chunk_count INTEGER DEFAULT 0,
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.user_vectorized_documents ENABLE ROW LEVEL SECURITY;

-- Users can only see their own documents
CREATE POLICY "Users can view own vectorized documents"
ON public.user_vectorized_documents FOR SELECT
TO authenticated
USING (auth.uid() = user_id);

-- Users can insert their own documents
CREATE POLICY "Users can insert own vectorized documents"
ON public.user_vectorized_documents FOR INSERT
TO authenticated
WITH CHECK (auth.uid() = user_id);

-- Users can update their own documents
CREATE POLICY "Users can update own vectorized documents"
ON public.user_vectorized_documents FOR UPDATE
TO authenticated
USING (auth.uid() = user_id);

-- Users can delete their own documents
CREATE POLICY "Users can delete own vectorized documents"
ON public.user_vectorized_documents FOR DELETE
TO authenticated
USING (auth.uid() = user_id);

-- Table for user-level document chunks (embeddings)
CREATE TABLE public.user_document_chunks (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  document_id UUID NOT NULL REFERENCES public.user_vectorized_documents(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  chunk_index INTEGER NOT NULL DEFAULT 0,
  content TEXT NOT NULL,
  embedding vector(1536),
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.user_document_chunks ENABLE ROW LEVEL SECURITY;

-- Users can only see their own chunks
CREATE POLICY "Users can view own document chunks"
ON public.user_document_chunks FOR SELECT
TO authenticated
USING (auth.uid() = user_id);

-- Users can insert their own chunks
CREATE POLICY "Users can insert own document chunks"
ON public.user_document_chunks FOR INSERT
TO authenticated
WITH CHECK (auth.uid() = user_id);

-- Users can delete their own chunks
CREATE POLICY "Users can delete own document chunks"
ON public.user_document_chunks FOR DELETE
TO authenticated
USING (auth.uid() = user_id);

-- Index for vector similarity search
CREATE INDEX idx_user_document_chunks_embedding ON public.user_document_chunks
USING ivfflat (embedding vector_cosine_ops) WITH (lists = 100);

-- Index for fast lookups
CREATE INDEX idx_user_vectorized_documents_user_id ON public.user_vectorized_documents(user_id);
CREATE INDEX idx_user_document_chunks_document_id ON public.user_document_chunks(document_id);
CREATE INDEX idx_user_document_chunks_user_id ON public.user_document_chunks(user_id);

-- RPC for semantic search on user documents
CREATE OR REPLACE FUNCTION public.match_user_document_chunks(
  query_embedding vector(1536),
  p_user_id UUID,
  document_ids_filter UUID[] DEFAULT NULL,
  match_count INTEGER DEFAULT 8
)
RETURNS TABLE (
  id UUID,
  document_id UUID,
  chunk_index INTEGER,
  content TEXT,
  metadata JSONB,
  similarity FLOAT
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, extensions
AS $$
  SELECT
    udc.id,
    udc.document_id,
    udc.chunk_index,
    udc.content,
    udc.metadata,
    1 - (udc.embedding <=> query_embedding) AS similarity
  FROM public.user_document_chunks udc
  WHERE udc.user_id = p_user_id
    AND (document_ids_filter IS NULL OR udc.document_id = ANY(document_ids_filter))
  ORDER BY udc.embedding <=> query_embedding
  LIMIT match_count;
$$;

-- Trigger for updated_at
CREATE TRIGGER update_user_vectorized_documents_updated_at
BEFORE UPDATE ON public.user_vectorized_documents
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();
