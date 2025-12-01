-- Remove AI Center user type - Complete with function recreation

-- Step 1: Migrate existing AI Center users to Administrator
UPDATE public.profiles 
SET user_type = 'admin'::user_type
WHERE user_type = 'ai_center'::user_type;

-- Step 2: Drop ALL policies that reference user_type or AI Center

-- Public schema policies
DROP POLICY IF EXISTS "Anyone can view agents" ON public.agents;
DROP POLICY IF EXISTS "Only AI Center can manage agents" ON public.agents;

DROP POLICY IF EXISTS "AI Center users can manage stages" ON public.stages;
DROP POLICY IF EXISTS "Only AI Center can manage stages" ON public.stages;
DROP POLICY IF EXISTS "Users can view stages" ON public.stages;

DROP POLICY IF EXISTS "Only AI Center can manage stage categories" ON public.stage_categories;
DROP POLICY IF EXISTS "Users can view stage categories" ON public.stage_categories;

DROP POLICY IF EXISTS "PM and AI Center can manage project stages" ON public.project_stages;
DROP POLICY IF EXISTS "All users can view project stages" ON public.project_stages;

DROP POLICY IF EXISTS "Agent users can view all projects" ON public.projects;
DROP POLICY IF EXISTS "Only admin, PM and AI Center can create projects" ON public.projects;
DROP POLICY IF EXISTS "Project managers and admins can view all projects" ON public.projects;

-- Storage schema policies
DROP POLICY IF EXISTS "Admins and AI Center can upload agent icons" ON storage.objects;
DROP POLICY IF EXISTS "Admins and AI Center can update agent icons" ON storage.objects;
DROP POLICY IF EXISTS "Admins and AI Center can delete agent icons" ON storage.objects;

-- Step 3: Drop function that depends on user_type enum
DROP FUNCTION IF EXISTS public.get_user_profile_with_type(uuid);

-- Step 4: Remove default values
ALTER TABLE public.profiles ALTER COLUMN user_type DROP DEFAULT;
ALTER TABLE public.user_invitations ALTER COLUMN user_type DROP DEFAULT;

-- Step 5: Change enum type
ALTER TYPE public.user_type RENAME TO user_type_old;
CREATE TYPE public.user_type AS ENUM ('admin', 'project_manager', 'agent_user');

ALTER TABLE public.profiles 
  ALTER COLUMN user_type TYPE public.user_type 
  USING user_type::text::public.user_type;

ALTER TABLE public.user_invitations 
  ALTER COLUMN user_type TYPE public.user_type 
  USING user_type::text::public.user_type;

DROP TYPE public.user_type_old;

-- Step 6: Restore defaults
ALTER TABLE public.profiles ALTER COLUMN user_type SET DEFAULT 'agent_user'::user_type;
ALTER TABLE public.user_invitations ALTER COLUMN user_type SET DEFAULT 'agent_user'::user_type;

-- Step 7: Recreate function with new enum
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
STABLE
SECURITY DEFINER
SET search_path = public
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

-- Step 8: Recreate policies without AI Center references

-- Public schema policies
CREATE POLICY "Anyone can view agents"
ON public.agents
FOR SELECT
TO authenticated
USING (true);

CREATE POLICY "Admins can manage agents"
ON public.agents
FOR ALL
TO authenticated
USING (has_role(auth.uid(), 'admin'::app_role))
WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Users can view stages"
ON public.stages
FOR SELECT
TO authenticated
USING (true);

CREATE POLICY "Admins can manage stages"
ON public.stages
FOR ALL
TO authenticated
USING (has_role(auth.uid(), 'admin'::app_role))
WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Users can view stage categories"
ON public.stage_categories
FOR SELECT
TO authenticated
USING (true);

CREATE POLICY "Admins can manage stage categories"
ON public.stage_categories
FOR ALL
TO authenticated
USING (has_role(auth.uid(), 'admin'::app_role))
WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "PM and Admin can manage project stages"
ON public.project_stages
FOR ALL
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.projects p
    INNER JOIN public.profiles prof ON p.user_id = prof.id
    WHERE p.id = project_stages.project_id
    AND p.user_id = auth.uid()
    AND prof.user_type = 'project_manager'::user_type
  )
  OR has_role(auth.uid(), 'admin'::app_role)
);

CREATE POLICY "All users can view project stages"
ON public.project_stages
FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.projects p
    WHERE p.id = project_stages.project_id
  )
  OR EXISTS (
    SELECT 1 FROM public.project_roles pr
    WHERE pr.project_id = project_stages.project_id
    AND pr.user_id = auth.uid()
  )
);

CREATE POLICY "Admin and PM can create projects"
ON public.projects
FOR INSERT
TO authenticated
WITH CHECK (
  (auth.uid() = user_id) 
  AND EXISTS (
    SELECT 1 FROM public.profiles
    WHERE profiles.id = auth.uid()
    AND profiles.user_type IN ('admin'::user_type, 'project_manager'::user_type)
  )
);

CREATE POLICY "Agent users can view all projects"
ON public.projects
FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.profiles
    WHERE profiles.id = auth.uid()
    AND profiles.user_type = 'agent_user'::user_type
  )
);

CREATE POLICY "PM and Admin can view all projects"
ON public.projects
FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.profiles
    WHERE profiles.id = auth.uid()
    AND profiles.user_type IN ('project_manager'::user_type, 'admin'::user_type)
  )
  OR has_role(auth.uid(), 'admin'::app_role)
);

-- Storage policies
CREATE POLICY "Admins can upload agent icons"
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'agent-documents'
  AND has_role(auth.uid(), 'admin'::app_role)
);

CREATE POLICY "Admins can update agent icons"
ON storage.objects
FOR UPDATE
TO authenticated
USING (
  bucket_id = 'agent-documents'
  AND has_role(auth.uid(), 'admin'::app_role)
);

CREATE POLICY "Admins can delete agent icons"
ON storage.objects
FOR DELETE
TO authenticated
USING (
  bucket_id = 'agent-documents'
  AND has_role(auth.uid(), 'admin'::app_role)
);

-- Comments
COMMENT ON POLICY "Admins can manage agents" ON public.agents IS 
'Only administrators can create, edit and delete agents.';

COMMENT ON POLICY "Admins can manage stages" ON public.stages IS 
'Only administrators can create, edit and delete global stage templates.';

COMMENT ON POLICY "Admins can manage stage categories" ON public.stage_categories IS 
'Only administrators can create, edit and delete stage categories.';

COMMENT ON POLICY "PM and Admin can manage project stages" ON public.project_stages IS 
'Project owners with user_type=project_manager and administrators can create, edit and delete project-specific stages.';