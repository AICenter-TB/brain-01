-- Remover a constraint antiga e criar uma nova que inclui 'page_access'
ALTER TABLE public.auth_logs DROP CONSTRAINT IF EXISTS auth_logs_event_type_check;

-- Adicionar nova constraint com todos os tipos permitidos
ALTER TABLE public.auth_logs ADD CONSTRAINT auth_logs_event_type_check 
  CHECK (event_type IN ('login', 'logout', 'document_generated', 'page_access'));