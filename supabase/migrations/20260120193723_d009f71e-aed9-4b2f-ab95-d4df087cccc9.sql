-- Fix permissions for keyless auth sessions table used by auth-proxy
-- The auth-proxy uses the service_role key; it must be able to INSERT/SELECT/UPDATE on sessoes_opacas.

-- Ensure RLS won't interfere (service_role usually bypasses RLS, but keep this table non-public by privileges)
ALTER TABLE public.sessoes_opacas DISABLE ROW LEVEL SECURITY;

-- Ensure service_role can access the table
GRANT USAGE ON SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON TABLE public.sessoes_opacas TO service_role;

-- Ensure the public API roles cannot access it
REVOKE ALL PRIVILEGES ON TABLE public.sessoes_opacas FROM anon;
REVOKE ALL PRIVILEGES ON TABLE public.sessoes_opacas FROM authenticated;