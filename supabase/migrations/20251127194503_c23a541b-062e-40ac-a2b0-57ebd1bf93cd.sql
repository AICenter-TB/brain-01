-- Remover tipos 'client' e 'viewer' do enum user_type

-- Step 1: Remover TODAS as políticas que dependem da coluna user_type
DROP POLICY IF EXISTS "AI Center and Admin users can manage agents" ON public.agents;
DROP POLICY IF EXISTS "AI Center and Admin users can manage stage categories" ON public.stage_categories;
DROP POLICY IF EXISTS "AI Center and Admin users can manage stages" ON public.stages;
DROP POLICY IF EXISTS "Project managers can view all projects" ON public.projects;
DROP POLICY IF EXISTS "Admins and AI Center can upload agent icons" ON storage.objects;
DROP POLICY IF EXISTS "Admins and AI Center can delete agent icons" ON storage.objects;
DROP POLICY IF EXISTS "Admins and AI Center can update agent icons" ON storage.objects;

-- Step 2: Remover função que depende do tipo
DROP FUNCTION IF EXISTS public.get_user_profile_with_type(uuid);

-- Step 3: Remover defaults das colunas
ALTER TABLE public.profiles ALTER COLUMN user_type DROP DEFAULT;
ALTER TABLE public.user_invitations ALTER COLUMN user_type DROP DEFAULT;

-- Step 4: Criar novo enum
CREATE TYPE public.user_type_new AS ENUM ('admin', 'project_manager', 'agent_user', 'ai_center');

-- Step 5: Atualizar tabelas
ALTER TABLE public.profiles 
  ALTER COLUMN user_type TYPE public.user_type_new 
  USING user_type::text::public.user_type_new;

ALTER TABLE public.user_invitations 
  ALTER COLUMN user_type TYPE public.user_type_new 
  USING user_type::text::public.user_type_new;

-- Step 6: Remover enum antigo e renomear
DROP TYPE public.user_type;
ALTER TYPE public.user_type_new RENAME TO user_type;

-- Step 7: Restaurar defaults
ALTER TABLE public.profiles ALTER COLUMN user_type SET DEFAULT 'agent_user'::user_type;
ALTER TABLE public.user_invitations ALTER COLUMN user_type SET DEFAULT 'agent_user'::user_type;

-- Step 8: Recriar função
CREATE OR REPLACE FUNCTION public.get_user_profile_with_type(user_id_param uuid)
RETURNS TABLE(
  id uuid,
  display_name text,
  email text,
  user_type user_type,
  system_role app_role,
  cargo text,
  bio text
)
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT 
    p.id,
    p.display_name,
    p.email,
    p.user_type,
    COALESCE(ur.role, 'user'::public.app_role) as system_role,
    p.cargo,
    p.bio
  FROM public.profiles p
  LEFT JOIN public.user_roles ur ON p.id = ur.user_id
  WHERE p.id = user_id_param;
$$;

-- Step 9: Recriar políticas RLS com as novas regras de permissão

-- Agents: AI Center e Admin podem gerenciar
CREATE POLICY "AI Center and Admin users can manage agents"
ON public.agents
FOR ALL
TO authenticated
USING (
  (EXISTS (
    SELECT 1 FROM public.profiles
    WHERE profiles.id = auth.uid() 
    AND profiles.user_type IN ('ai_center', 'admin')
  )) 
  OR has_role(auth.uid(), 'admin'::app_role)
);

-- Stage Categories: AI Center e Admin podem gerenciar
CREATE POLICY "AI Center and Admin users can manage stage categories"
ON public.stage_categories
FOR ALL
TO authenticated
USING (
  (EXISTS (
    SELECT 1 FROM public.profiles
    WHERE profiles.id = auth.uid() 
    AND profiles.user_type IN ('ai_center', 'admin')
  )) 
  OR has_role(auth.uid(), 'admin'::app_role)
);

-- Stages: AI Center pode gerenciar (Admin NÃO pode criar etapas)
CREATE POLICY "AI Center users can manage stages"
ON public.stages
FOR ALL
TO authenticated
USING (
  (EXISTS (
    SELECT 1 FROM public.profiles
    WHERE profiles.id = auth.uid() 
    AND profiles.user_type = 'ai_center'
  ))
);

-- Projects: Project Managers e Admin podem ver todos os projetos
CREATE POLICY "Project managers and admins can view all projects"
ON public.projects
FOR SELECT
TO authenticated
USING (
  (EXISTS (
    SELECT 1 FROM public.profiles
    WHERE profiles.id = auth.uid() 
    AND profiles.user_type IN ('project_manager', 'admin')
  )) 
  OR has_role(auth.uid(), 'admin'::app_role)
);

-- Storage: Admins e AI Center podem gerenciar ícones de agentes
CREATE POLICY "Admins and AI Center can upload agent icons"
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'agent-icons'
  AND (
    EXISTS (
      SELECT 1 FROM public.profiles
      WHERE profiles.id = auth.uid()
      AND profiles.user_type IN ('admin', 'ai_center')
    )
    OR has_role(auth.uid(), 'admin'::app_role)
  )
);

CREATE POLICY "Admins and AI Center can update agent icons"
ON storage.objects
FOR UPDATE
TO authenticated
USING (
  bucket_id = 'agent-icons'
  AND (
    EXISTS (
      SELECT 1 FROM public.profiles
      WHERE profiles.id = auth.uid()
      AND profiles.user_type IN ('admin', 'ai_center')
    )
    OR has_role(auth.uid(), 'admin'::app_role)
  )
);

CREATE POLICY "Admins and AI Center can delete agent icons"
ON storage.objects
FOR DELETE
TO authenticated
USING (
  bucket_id = 'agent-icons'
  AND (
    EXISTS (
      SELECT 1 FROM public.profiles
      WHERE profiles.id = auth.uid()
      AND profiles.user_type IN ('admin', 'ai_center')
    )
    OR has_role(auth.uid(), 'admin'::app_role)
  )
);