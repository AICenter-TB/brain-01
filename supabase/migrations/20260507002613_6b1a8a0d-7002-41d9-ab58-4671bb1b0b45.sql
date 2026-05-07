
-- 1. Update project_tasks ALL policy to include project members
DROP POLICY IF EXISTS "Users can manage project tasks" ON public.project_tasks;
CREATE POLICY "Users can manage project tasks"
ON public.project_tasks
FOR ALL
USING (
  has_role(auth.uid(), 'admin'::app_role)
  OR is_project_member(project_id, auth.uid())
)
WITH CHECK (
  has_role(auth.uid(), 'admin'::app_role)
  OR is_project_member(project_id, auth.uid())
);

-- 2. Update project_deliverables ALL policy to include project members
DROP POLICY IF EXISTS "Users can manage project deliverables" ON public.project_deliverables;
CREATE POLICY "Users can manage project deliverables"
ON public.project_deliverables
FOR ALL
USING (
  has_role(auth.uid(), 'admin'::app_role)
  OR is_project_member(project_id, auth.uid())
)
WITH CHECK (
  has_role(auth.uid(), 'admin'::app_role)
  OR is_project_member(project_id, auth.uid())
);

-- 3. Update project_stages ALL policy to include project members
DROP POLICY IF EXISTS "PM and Admin can manage project stages" ON public.project_stages;
CREATE POLICY "Users can manage project stages"
ON public.project_stages
FOR ALL
USING (
  has_role(auth.uid(), 'admin'::app_role)
  OR is_project_member(project_id, auth.uid())
)
WITH CHECK (
  has_role(auth.uid(), 'admin'::app_role)
  OR is_project_member(project_id, auth.uid())
);

-- 4. Create function to auto-sync project_roles when team member is added
CREATE OR REPLACE FUNCTION public.sync_team_member_to_project_roles()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  profile_user_id uuid;
BEGIN
  IF TG_OP = 'INSERT' THEN
    -- Find the user_id from profiles by email
    SELECT id INTO profile_user_id
    FROM public.profiles
    WHERE email = NEW.email
    LIMIT 1;

    IF profile_user_id IS NOT NULL THEN
      INSERT INTO public.project_roles (user_id, project_id, role, assigned_by)
      VALUES (profile_user_id, NEW.project_id, 'member', profile_user_id)
      ON CONFLICT (user_id, project_id) DO NOTHING;
    END IF;

    RETURN NEW;
  ELSIF TG_OP = 'DELETE' THEN
    -- Find the user_id from profiles by email
    SELECT id INTO profile_user_id
    FROM public.profiles
    WHERE email = OLD.email
    LIMIT 1;

    IF profile_user_id IS NOT NULL THEN
      -- Only remove if role is 'member' (don't remove owners/managers)
      DELETE FROM public.project_roles
      WHERE user_id = profile_user_id
        AND project_id = OLD.project_id
        AND role = 'member';
    END IF;

    RETURN OLD;
  END IF;

  RETURN NULL;
END;
$$;

-- 5. Create trigger
DROP TRIGGER IF EXISTS sync_team_member_roles ON public.project_team_members;
CREATE TRIGGER sync_team_member_roles
AFTER INSERT OR DELETE ON public.project_team_members
FOR EACH ROW
EXECUTE FUNCTION public.sync_team_member_to_project_roles();

-- 6. Backfill: create project_roles entries for existing team members that don't have one
INSERT INTO public.project_roles (user_id, project_id, role, assigned_by)
SELECT p.id, ptm.project_id, 'member'::project_role_enum, p.id
FROM public.project_team_members ptm
JOIN public.profiles p ON p.email = ptm.email
WHERE NOT EXISTS (
  SELECT 1 FROM public.project_roles pr
  WHERE pr.user_id = p.id AND pr.project_id = ptm.project_id
)
ON CONFLICT (user_id, project_id) DO NOTHING;

-- 7. Check if project_documents has RLS and add member policy
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables 
    WHERE table_schema = 'public' AND table_name = 'project_documents'
  ) THEN
    -- Drop and recreate management policy for project_documents if it exists
    EXECUTE 'DROP POLICY IF EXISTS "Users can manage project documents" ON public.project_documents';
    EXECUTE 'CREATE POLICY "Users can manage project documents" ON public.project_documents FOR ALL USING (has_role(auth.uid(), ''admin''::app_role) OR is_project_member(project_id, auth.uid())) WITH CHECK (has_role(auth.uid(), ''admin''::app_role) OR is_project_member(project_id, auth.uid()))';
  END IF;
END $$;
