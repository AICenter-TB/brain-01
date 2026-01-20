-- Move extensions out of public schema (database linter: extension_in_public)
-- Supabase recommends keeping extensions in a dedicated schema.

CREATE SCHEMA IF NOT EXISTS extensions;

-- Move pgvector extension
ALTER EXTENSION vector SET SCHEMA extensions;

-- Allow typical roles to use it
GRANT USAGE ON SCHEMA extensions TO anon, authenticated, service_role;