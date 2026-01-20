-- Fix auth-proxy 500 caused by missing privileges on opaque sessions table
-- Service role must be able to manage sessions; public API roles must not.

-- Ensure RLS doesn't interfere (service_role bypasses RLS, but we keep the table non-queryable from API roles anyway)
ALTER TABLE public.sessoes_opacas DISABLE ROW LEVEL SECURITY;

-- Grant full access to service_role (used by auth-proxy)
GRANT ALL PRIVILEGES ON TABLE public.sessoes_opacas TO service_role;

-- Remove any access from anon/authenticated
REVOKE ALL PRIVILEGES ON TABLE public.sessoes_opacas FROM anon;
REVOKE ALL PRIVILEGES ON TABLE public.sessoes_opacas FROM authenticated;

-- Also ensure sequences (if any) aren't an issue
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO service_role;
REVOKE ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public FROM anon;
REVOKE ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public FROM authenticated;