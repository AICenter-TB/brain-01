-- Adicionar novos campos para nova estrutura de pastas SharePoint v2
ALTER TABLE public.projects
  ADD COLUMN IF NOT EXISTS sharepoint_client_folder_id text,
  ADD COLUMN IF NOT EXISTS sharepoint_year_folder_id text,
  ADD COLUMN IF NOT EXISTS sharepoint_structure_version text NOT NULL DEFAULT 'v2';

-- Backfill: marcar todos os projetos JÁ EXISTENTES como 'legacy'
-- (apenas os que foram criados antes desta migration)
UPDATE public.projects
SET sharepoint_structure_version = 'legacy'
WHERE created_at < now()
  AND sharepoint_structure_version = 'v2';

-- Constraint para garantir apenas valores válidos
ALTER TABLE public.projects
  DROP CONSTRAINT IF EXISTS projects_sharepoint_structure_version_check;

ALTER TABLE public.projects
  ADD CONSTRAINT projects_sharepoint_structure_version_check
  CHECK (sharepoint_structure_version IN ('legacy', 'v2'));

-- Índice para queries por versão
CREATE INDEX IF NOT EXISTS idx_projects_sharepoint_structure_version
  ON public.projects(sharepoint_structure_version);