-- Add extraction status to track PDF/text extraction progress
ALTER TABLE public.project_uploaded_documents
  ADD COLUMN IF NOT EXISTS extraction_status TEXT NOT NULL DEFAULT 'pending',
  ADD COLUMN IF NOT EXISTS extraction_error TEXT,
  ADD COLUMN IF NOT EXISTS page_count INTEGER;

-- Chunks table for RAG
CREATE TABLE IF NOT EXISTS public.project_document_chunks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id UUID NOT NULL REFERENCES public.project_uploaded_documents(id) ON DELETE CASCADE,
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  chunk_index INTEGER NOT NULL,
  content TEXT NOT NULL,
  embedding extensions.vector(1536),
  token_count INTEGER,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.project_document_chunks ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can read chunks of accessible projects"
  ON public.project_document_chunks
  FOR SELECT
  USING (public.is_project_member(project_id, auth.uid()));

CREATE POLICY "Service role manages chunks"
  ON public.project_document_chunks
  FOR ALL
  USING (false)
  WITH CHECK (false);

CREATE INDEX IF NOT EXISTS project_document_chunks_document_id_idx
  ON public.project_document_chunks(document_id);

CREATE INDEX IF NOT EXISTS project_document_chunks_project_id_idx
  ON public.project_document_chunks(project_id);

CREATE INDEX IF NOT EXISTS project_document_chunks_embedding_hnsw_idx
  ON public.project_document_chunks
  USING hnsw (embedding extensions.vector_cosine_ops);

-- Similarity search function
CREATE OR REPLACE FUNCTION public.match_document_chunks(
  query_embedding extensions.vector,
  match_count INTEGER DEFAULT 8,
  project_id_filter UUID DEFAULT NULL,
  document_ids_filter UUID[] DEFAULT NULL
)
RETURNS TABLE(
  id UUID,
  document_id UUID,
  project_id UUID,
  chunk_index INTEGER,
  content TEXT,
  metadata JSONB,
  similarity DOUBLE PRECISION
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
BEGIN
  RETURN QUERY
  SELECT
    c.id,
    c.document_id,
    c.project_id,
    c.chunk_index,
    c.content,
    c.metadata,
    1 - (c.embedding <=> query_embedding) AS similarity
  FROM public.project_document_chunks c
  WHERE
    (project_id_filter IS NULL OR c.project_id = project_id_filter)
    AND (document_ids_filter IS NULL OR c.document_id = ANY(document_ids_filter))
    AND c.embedding IS NOT NULL
  ORDER BY c.embedding <=> query_embedding
  LIMIT match_count;
END;
$$;