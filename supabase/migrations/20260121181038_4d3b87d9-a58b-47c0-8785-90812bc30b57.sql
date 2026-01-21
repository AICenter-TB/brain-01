-- Permitir criação de entidades de settings (clients, sectors, project_types) por usuários autenticados
-- e permitir listagem de diretório de perfis para seleção de membros/PMPO.

-- ========== CLIENTS ==========
ALTER TABLE public.clients ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated can create clients" ON public.clients;
CREATE POLICY "Authenticated can create clients"
ON public.clients
FOR INSERT
WITH CHECK (auth.uid() IS NOT NULL);

-- ========== SECTORS ==========
ALTER TABLE public.sectors ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated can create sectors" ON public.sectors;
CREATE POLICY "Authenticated can create sectors"
ON public.sectors
FOR INSERT
WITH CHECK (auth.uid() IS NOT NULL);

-- ========== PROJECT TYPES ==========
ALTER TABLE public.project_types ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated can create project types" ON public.project_types;
CREATE POLICY "Authenticated can create project types"
ON public.project_types
FOR INSERT
WITH CHECK (auth.uid() IS NOT NULL);

-- ========== PROFILES (Directory) ==========
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated can view profiles directory" ON public.profiles;
CREATE POLICY "Authenticated can view profiles directory"
ON public.profiles
FOR SELECT
USING (auth.uid() IS NOT NULL);
