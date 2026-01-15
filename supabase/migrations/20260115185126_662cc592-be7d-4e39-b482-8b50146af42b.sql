
-- 1. Remover função antiga primeiro (necessário porque vamos alterar o retorno)
DROP FUNCTION IF EXISTS public.get_user_profile_with_type(uuid);

-- 2. Criar novo enum para os 4 papéis do sistema
CREATE TYPE public.user_role AS ENUM ('admin', 'c_level', 'pm_po', 'especialista');

-- 3. Adicionar coluna user_role na tabela profiles
ALTER TABLE public.profiles 
ADD COLUMN IF NOT EXISTS user_role public.user_role DEFAULT 'especialista';

-- 4. Criar tabela de permissões do sistema
CREATE TABLE public.system_permissions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL UNIQUE,
    description TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 5. Inserir as 12 permissões oficiais
INSERT INTO public.system_permissions (name, description) VALUES
    ('CRIA_PROJETO', 'Permite criar novos projetos'),
    ('EDITA_PROJETO', 'Permite editar projetos existentes'),
    ('EXECUTA_ETAPAS', 'Permite executar etapas de projetos'),
    ('ACESSA_PM_PO_DASHBOARD', 'Permite acessar o dashboard de PM/PO'),
    ('ACESSA_OUTROS_PROJETOS', 'Permite visualizar projetos de outros usuários'),
    ('ACESSA_BACKOFFICE', 'Permite acessar o backoffice'),
    ('EXECUTA_BUSCAS_COMPLETAS', 'Permite executar buscas completas no sistema'),
    ('ACESSA_PAINEL_ADMINISTRATIVO', 'Permite acessar o painel administrativo'),
    ('CRIA_EDITA_USUARIO', 'Permite criar e editar usuários'),
    ('CRIA_EDITA_STAGES', 'Permite criar e editar stages'),
    ('CRIA_EDITA_STAGES_CATEGORY', 'Permite criar e editar categorias de stages'),
    ('CRIA_EDITA_AGENTES', 'Permite criar e editar agentes');

-- 6. Criar tabela de mapeamento papel -> permissões
CREATE TABLE public.role_permissions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    role public.user_role NOT NULL,
    permission_id UUID NOT NULL REFERENCES public.system_permissions(id) ON DELETE CASCADE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE (role, permission_id)
);

-- 7. Popular matriz de permissões - Admin: TODAS as permissões
INSERT INTO public.role_permissions (role, permission_id)
SELECT 'admin'::public.user_role, id FROM public.system_permissions;

-- 8. C-Level: 7 permissões específicas
INSERT INTO public.role_permissions (role, permission_id)
SELECT 'c_level'::public.user_role, id FROM public.system_permissions 
WHERE name IN (
    'CRIA_PROJETO',
    'EDITA_PROJETO',
    'EXECUTA_ETAPAS',
    'ACESSA_PM_PO_DASHBOARD',
    'ACESSA_OUTROS_PROJETOS',
    'ACESSA_BACKOFFICE',
    'EXECUTA_BUSCAS_COMPLETAS'
);

-- 9. PM/PO: 5 permissões específicas
INSERT INTO public.role_permissions (role, permission_id)
SELECT 'pm_po'::public.user_role, id FROM public.system_permissions 
WHERE name IN (
    'CRIA_PROJETO',
    'EDITA_PROJETO',
    'EXECUTA_ETAPAS',
    'ACESSA_PM_PO_DASHBOARD',
    'ACESSA_OUTROS_PROJETOS'
);

-- 10. Especialista: apenas 1 permissão
INSERT INTO public.role_permissions (role, permission_id)
SELECT 'especialista'::public.user_role, id FROM public.system_permissions 
WHERE name = 'EXECUTA_ETAPAS';

-- 11. Habilitar RLS nas novas tabelas
ALTER TABLE public.system_permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.role_permissions ENABLE ROW LEVEL SECURITY;

-- 12. Políticas de leitura
CREATE POLICY "Authenticated users can view permissions"
ON public.system_permissions FOR SELECT
TO authenticated
USING (true);

CREATE POLICY "Authenticated users can view role permissions"
ON public.role_permissions FOR SELECT
TO authenticated
USING (true);

-- 13. Função para verificar se usuário tem determinada permissão
CREATE OR REPLACE FUNCTION public.user_has_permission(_user_id UUID, _permission_name TEXT)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.profiles p
        JOIN public.role_permissions rp ON rp.role = p.user_role
        JOIN public.system_permissions sp ON sp.id = rp.permission_id
        WHERE p.id = _user_id
        AND sp.name = _permission_name
    )
$$;

-- 14. Função para obter todas as permissões de um usuário
CREATE OR REPLACE FUNCTION public.get_user_permissions(_user_id UUID)
RETURNS TABLE(permission_name TEXT)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT sp.name
    FROM public.profiles p
    JOIN public.role_permissions rp ON rp.role = p.user_role
    JOIN public.system_permissions sp ON sp.id = rp.permission_id
    WHERE p.id = _user_id
$$;

-- 15. Função para obter o papel do usuário
CREATE OR REPLACE FUNCTION public.get_user_role(_user_id UUID)
RETURNS public.user_role
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT user_role FROM public.profiles WHERE id = _user_id
$$;

-- 16. Recriar função get_user_profile_with_type incluindo user_role
CREATE OR REPLACE FUNCTION public.get_user_profile_with_type(user_id_param uuid)
RETURNS TABLE(
    id uuid, 
    display_name text, 
    email text, 
    user_type user_type, 
    user_role user_role,
    system_role app_role, 
    cargo text, 
    bio text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = 'public'
AS $$
  SELECT 
    p.id,
    p.display_name,
    p.email,
    p.user_type,
    p.user_role,
    COALESCE(ur.role, 'user'::public.app_role) as system_role,
    p.cargo,
    p.bio
  FROM public.profiles p
  LEFT JOIN public.user_roles ur ON p.id = ur.user_id
  WHERE p.id = user_id_param;
$$;

-- 17. Atualizar trigger de novo usuário para usar user_role
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public'
AS $$
BEGIN
  INSERT INTO public.profiles (id, display_name, email, user_type, user_role)
  VALUES (
    NEW.id, 
    NEW.raw_user_meta_data->>'display_name', 
    NEW.email,
    'agent_user'::public.user_type,
    'especialista'::public.user_role
  );
  
  INSERT INTO public.user_roles (user_id, role)
  VALUES (NEW.id, 'user');
  
  RETURN NEW;
END;
$$;
