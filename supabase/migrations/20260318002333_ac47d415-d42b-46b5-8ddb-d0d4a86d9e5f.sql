
-- Add SharePoint folder reference columns for the new folder hierarchy
-- sharepoint_setup_folder_id: ID da pasta "Documentos do Setup" no SharePoint
ALTER TABLE public.projects ADD COLUMN IF NOT EXISTS sharepoint_setup_folder_id text;

-- sharepoint_folder_id on deliverables and tasks for caching folder IDs
ALTER TABLE public.project_deliverables ADD COLUMN IF NOT EXISTS sharepoint_folder_id text;
ALTER TABLE public.project_tasks ADD COLUMN IF NOT EXISTS sharepoint_folder_id text;
