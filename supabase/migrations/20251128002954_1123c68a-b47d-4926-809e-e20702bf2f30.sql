-- Fix permissions for agents, stages and project_stages tables

-- =============================================
-- TABLE: agents
-- =============================================
-- Drop existing policy
DROP POLICY IF EXISTS "AI Center and Admin users can manage agents" ON public.agents;

-- Only AI Center can create/edit/delete agents (Admin cannot)
CREATE POLICY "Only AI Center can manage agents"
ON public.agents
FOR ALL
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.profiles
    WHERE profiles.id = auth.uid()
    AND profiles.user_type = 'ai_center'::user_type
  )
);

-- =============================================
-- TABLE: stages (global templates)
-- =============================================
-- Drop existing policy
DROP POLICY IF EXISTS "AI Center and Admin users can manage stage categories" ON public.stages;

-- Only AI Center can manage global stage templates (Admin cannot)
CREATE POLICY "Only AI Center can manage stages"
ON public.stages
FOR ALL
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.profiles
    WHERE profiles.id = auth.uid()
    AND profiles.user_type = 'ai_center'::user_type
  )
);

-- =============================================
-- TABLE: stage_categories
-- =============================================
-- Drop existing policy
DROP POLICY IF EXISTS "AI Center and Admin users can manage stage categories" ON public.stage_categories;

-- Only AI Center can manage stage categories (Admin cannot)
CREATE POLICY "Only AI Center can manage stage categories"
ON public.stage_categories
FOR ALL
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.profiles
    WHERE profiles.id = auth.uid()
    AND profiles.user_type = 'ai_center'::user_type
  )
);

-- =============================================
-- TABLE: project_stages (project-specific stages)
-- =============================================
-- Drop existing policies
DROP POLICY IF EXISTS "Users can manage stages of their projects" ON public.project_stages;
DROP POLICY IF EXISTS "Users can view stages of their projects" ON public.project_stages;

-- Project Managers (owners) and AI Center can manage project stages
CREATE POLICY "PM and AI Center can manage project stages"
ON public.project_stages
FOR ALL
TO authenticated
USING (
  -- User is project owner with user_type project_manager or ai_center
  (
    EXISTS (
      SELECT 1 FROM public.projects p
      INNER JOIN public.profiles prof ON p.user_id = prof.id
      WHERE p.id = project_stages.project_id
      AND p.user_id = auth.uid()
      AND prof.user_type IN ('project_manager'::user_type, 'ai_center'::user_type)
    )
  )
  OR
  -- User is AI Center (can manage all project stages)
  (
    EXISTS (
      SELECT 1 FROM public.profiles
      WHERE profiles.id = auth.uid()
      AND profiles.user_type = 'ai_center'::user_type
    )
  )
);

-- All authenticated users can view project stages (for read-only access)
CREATE POLICY "All users can view project stages"
ON public.project_stages
FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.projects p
    WHERE p.id = project_stages.project_id
  )
  OR
  EXISTS (
    SELECT 1 FROM public.project_roles pr
    WHERE pr.project_id = project_stages.project_id
    AND pr.user_id = auth.uid()
  )
);

-- =============================================
-- COMMENT FOR DOCUMENTATION
-- =============================================
COMMENT ON POLICY "Only AI Center can manage agents" ON public.agents IS 
'Only users with user_type=ai_center can create, edit and delete agents. Admins cannot manage agents per business rules.';

COMMENT ON POLICY "Only AI Center can manage stages" ON public.stages IS 
'Only users with user_type=ai_center can create, edit and delete global stage templates. Admins cannot manage stages per business rules.';

COMMENT ON POLICY "Only AI Center can manage stage categories" ON public.stage_categories IS 
'Only users with user_type=ai_center can create, edit and delete stage categories. Admins cannot manage categories per business rules.';

COMMENT ON POLICY "PM and AI Center can manage project stages" ON public.project_stages IS 
'Project owners with user_type=project_manager or ai_center, and all ai_center users can create, edit and delete project-specific stages.';

COMMENT ON POLICY "All users can view project stages" ON public.project_stages IS 
'All authenticated users can view project stages for read-only access to other teams projects.';