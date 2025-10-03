-- Reabilitar RLS na tabela user_roles
-- As políticas já existem, apenas ativando o RLS
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;