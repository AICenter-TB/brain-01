-- Remove file_url column from agent_documents table
ALTER TABLE public.agent_documents DROP COLUMN IF EXISTS file_url;