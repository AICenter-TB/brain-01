-- Ensure default privileges also propagate to future objects (belt-and-braces)
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO service_role;

-- Ensure insert permission specifically on sessoes_opacas for service_role
-- (Needed because the table may have been created before role existed with privileges)
GRANT INSERT, SELECT, UPDATE, DELETE ON public.sessoes_opacas TO service_role;