-- Fix Admin permissions across all tables
-- Admin should have full access to everything EXCEPT agents, stages, and stage_categories

-- =============================================
-- TABLE: user_roles
-- =============================================
DROP POLICY IF EXISTS "Admins can manage user roles" ON public.user_roles;

CREATE POLICY "Admins can manage user roles"
ON public.user_roles
FOR ALL
TO authenticated
USING (has_role(auth.uid(), 'admin'::app_role))
WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

-- =============================================
-- TABLE: user_invitations
-- =============================================
DROP POLICY IF EXISTS "Admins can manage invitations" ON public.user_invitations;

CREATE POLICY "Admins can manage invitations"
ON public.user_invitations
FOR ALL
TO authenticated
USING (has_role(auth.uid(), 'admin'::app_role))
WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

-- =============================================
-- TABLE: project_roles
-- =============================================
DROP POLICY IF EXISTS "Admins can manage project roles" ON public.project_roles;

CREATE POLICY "Admins can manage project roles"
ON public.project_roles
FOR ALL
TO authenticated
USING (
  (auth.uid() = user_id) 
  OR has_role(auth.uid(), 'admin'::app_role)
  OR (
    EXISTS (
      SELECT 1 FROM public.projects
      WHERE projects.id = project_roles.project_id
      AND projects.user_id = auth.uid()
    )
  )
)
WITH CHECK (
  (auth.uid() = user_id)
  OR has_role(auth.uid(), 'admin'::app_role)
  OR (
    EXISTS (
      SELECT 1 FROM public.projects
      WHERE projects.id = project_roles.project_id
      AND projects.user_id = auth.uid()
    )
  )
);

-- =============================================
-- TABLE: projects
-- =============================================
DROP POLICY IF EXISTS "Admins can manage all projects" ON public.projects;

CREATE POLICY "Admins can manage all projects"
ON public.projects
FOR ALL
TO authenticated
USING (has_role(auth.uid(), 'admin'::app_role))
WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

-- =============================================
-- TABLE: project_objectives
-- =============================================
DROP POLICY IF EXISTS "Admins can manage all objectives" ON public.project_objectives;

CREATE POLICY "Admins can manage all objectives"
ON public.project_objectives
FOR ALL
TO authenticated
USING (has_role(auth.uid(), 'admin'::app_role));

-- =============================================
-- TABLE: project_preferences
-- =============================================
DROP POLICY IF EXISTS "Admins can manage all preferences" ON public.project_preferences;

CREATE POLICY "Admins can manage all preferences"
ON public.project_preferences
FOR ALL
TO authenticated
USING (has_role(auth.uid(), 'admin'::app_role));

-- =============================================
-- TABLE: project_priorities
-- =============================================
DROP POLICY IF EXISTS "Admins can manage all priorities" ON public.project_priorities;

CREATE POLICY "Admins can manage all priorities"
ON public.project_priorities
FOR ALL
TO authenticated
USING (has_role(auth.uid(), 'admin'::app_role));

-- =============================================
-- TABLE: project_scope_areas
-- =============================================
DROP POLICY IF EXISTS "Admins can manage all scope areas" ON public.project_scope_areas;

CREATE POLICY "Admins can manage all scope areas"
ON public.project_scope_areas
FOR ALL
TO authenticated
USING (has_role(auth.uid(), 'admin'::app_role));

-- =============================================
-- TABLE: project_team_members
-- =============================================
DROP POLICY IF EXISTS "Admins can manage all team members" ON public.project_team_members;

CREATE POLICY "Admins can manage all team members"
ON public.project_team_members
FOR ALL
TO authenticated
USING (has_role(auth.uid(), 'admin'::app_role));

-- =============================================
-- TABLE: project_actions
-- =============================================
DROP POLICY IF EXISTS "Admins can manage all project actions" ON public.project_actions;

CREATE POLICY "Admins can manage all project actions"
ON public.project_actions
FOR ALL
TO authenticated
USING (has_role(auth.uid(), 'admin'::app_role));

-- =============================================
-- TABLE: project_agents
-- =============================================
DROP POLICY IF EXISTS "Admins can manage all project agents" ON public.project_agents;

CREATE POLICY "Admins can manage all project agents"
ON public.project_agents
FOR ALL
TO authenticated
USING (has_role(auth.uid(), 'admin'::app_role));

-- =============================================
-- TABLE: agent_documents
-- =============================================
DROP POLICY IF EXISTS "Admins can manage all agent documents" ON public.agent_documents;

CREATE POLICY "Admins can manage all agent documents"
ON public.agent_documents
FOR ALL
TO authenticated
USING (has_role(auth.uid(), 'admin'::app_role));

-- =============================================
-- TABLE: agent_chat_messages
-- =============================================
DROP POLICY IF EXISTS "Admins can manage all agent chat messages" ON public.agent_chat_messages;

CREATE POLICY "Admins can manage all agent chat messages"
ON public.agent_chat_messages
FOR ALL
TO authenticated
USING (has_role(auth.uid(), 'admin'::app_role));

-- =============================================
-- TABLE: documents
-- =============================================
DROP POLICY IF EXISTS "Admins can manage all documents" ON public.documents;

CREATE POLICY "Admins can manage all documents"
ON public.documents
FOR ALL
TO authenticated
USING (has_role(auth.uid(), 'admin'::app_role));

-- =============================================
-- TABLE: project_uploaded_documents
-- =============================================
DROP POLICY IF EXISTS "Admins can manage all uploaded documents" ON public.project_uploaded_documents;

CREATE POLICY "Admins can manage all uploaded documents"
ON public.project_uploaded_documents
FOR ALL
TO authenticated
USING (has_role(auth.uid(), 'admin'::app_role));

-- =============================================
-- TABLE: kanban
-- =============================================
DROP POLICY IF EXISTS "Admins can manage all kanbans" ON public.kanban;

CREATE POLICY "Admins can manage all kanbans"
ON public.kanban
FOR ALL
TO authenticated
USING (has_role(auth.uid(), 'admin'::app_role));

-- =============================================
-- TABLE: kanban_columns
-- =============================================
DROP POLICY IF EXISTS "Admins can manage all kanban columns" ON public.kanban_columns;

CREATE POLICY "Admins can manage all kanban columns"
ON public.kanban_columns
FOR ALL
TO authenticated
USING (has_role(auth.uid(), 'admin'::app_role));

-- =============================================
-- TABLE: kanban_tasks
-- =============================================
DROP POLICY IF EXISTS "Admins can manage all kanban tasks" ON public.kanban_tasks;

CREATE POLICY "Admins can manage all kanban tasks"
ON public.kanban_tasks
FOR ALL
TO authenticated
USING (has_role(auth.uid(), 'admin'::app_role));

-- =============================================
-- TABLE: mind_maps
-- =============================================
DROP POLICY IF EXISTS "Admins can manage all mind maps" ON public.mind_maps;

CREATE POLICY "Admins can manage all mind maps"
ON public.mind_maps
FOR ALL
TO authenticated
USING (has_role(auth.uid(), 'admin'::app_role));

-- =============================================
-- TABLE: stage_completion_requests
-- =============================================
DROP POLICY IF EXISTS "Admins can manage all stage completion requests" ON public.stage_completion_requests;

CREATE POLICY "Admins can manage all stage completion requests"
ON public.stage_completion_requests
FOR ALL
TO authenticated
USING (has_role(auth.uid(), 'admin'::app_role));

-- =============================================
-- COMMENT FOR DOCUMENTATION
-- =============================================
COMMENT ON POLICY "Admins can manage all projects" ON public.projects IS 
'Administrators have full access to view and edit all projects across the platform.';

COMMENT ON POLICY "Admins can manage user roles" ON public.user_roles IS 
'Administrators can create, edit and delete user roles for user management.';

COMMENT ON POLICY "Admins can manage invitations" ON public.user_invitations IS 
'Administrators can create, edit and delete user invitations.';