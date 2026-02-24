-- Adicionar colunas de referência do SharePoint na tabela projects
ALTER TABLE public.projects 
ADD COLUMN IF NOT EXISTS sharepoint_folder_id text,
ADD COLUMN IF NOT EXISTS sharepoint_drive_id text;