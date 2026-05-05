
ALTER TABLE public.user_vectorized_documents
  ADD COLUMN IF NOT EXISTS total_chunks integer DEFAULT 0,
  ADD COLUMN IF NOT EXISTS processed_chunks integer DEFAULT 0;

ALTER TABLE public.project_uploaded_documents
  ADD COLUMN IF NOT EXISTS total_chunks integer DEFAULT 0,
  ADD COLUMN IF NOT EXISTS processed_chunks integer DEFAULT 0;
