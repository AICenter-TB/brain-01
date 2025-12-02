-- Create a function to check if a user is part of a project
-- This consolidates all project membership checks
CREATE OR REPLACE FUNCTION public.is_project_member(project_id_param uuid, user_id_param uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM projects 
    WHERE id = project_id_param 
    AND (
      user_id = user_id_param OR 
      pm_po_id = user_id_param
    )
  ) OR EXISTS (
    SELECT 1 FROM project_roles
    WHERE project_id = project_id_param 
    AND user_id = user_id_param
  ) OR EXISTS (
    SELECT 1 FROM project_team_members ptm
    JOIN profiles p ON p.email = ptm.email
    WHERE ptm.project_id = project_id_param
    AND p.id = user_id_param
  );
$$;

-- Update project_roles policies to allow project owners to manage roles
DROP POLICY IF EXISTS "project_roles_select" ON public.project_roles;
DROP POLICY IF EXISTS "project_roles_insert" ON public.project_roles;
DROP POLICY IF EXISTS "project_roles_update" ON public.project_roles;
DROP POLICY IF EXISTS "project_roles_delete" ON public.project_roles;

-- Allow viewing roles if admin, owner of project, or the user themselves
CREATE POLICY "project_roles_select"
ON public.project_roles
FOR SELECT
TO public
USING (
  has_role(auth.uid(), 'admin'::app_role) 
  OR auth.uid() = user_id
  OR EXISTS (
    SELECT 1 FROM projects 
    WHERE projects.id = project_roles.project_id 
    AND (projects.user_id = auth.uid() OR projects.pm_po_id = auth.uid())
  )
);

-- Allow creating roles if admin or owner of project
CREATE POLICY "project_roles_insert"
ON public.project_roles
FOR INSERT
TO public
WITH CHECK (
  has_role(auth.uid(), 'admin'::app_role)
  OR EXISTS (
    SELECT 1 FROM projects 
    WHERE projects.id = project_roles.project_id 
    AND (projects.user_id = auth.uid() OR projects.pm_po_id = auth.uid())
  )
);

-- Allow updating roles if admin or owner of project
CREATE POLICY "project_roles_update"
ON public.project_roles
FOR UPDATE
TO public
USING (
  has_role(auth.uid(), 'admin'::app_role)
  OR EXISTS (
    SELECT 1 FROM projects 
    WHERE projects.id = project_roles.project_id 
    AND (projects.user_id = auth.uid() OR projects.pm_po_id = auth.uid())
  )
);

-- Allow deleting roles if admin or owner of project
CREATE POLICY "project_roles_delete"
ON public.project_roles
FOR DELETE
TO public
USING (
  has_role(auth.uid(), 'admin'::app_role)
  OR EXISTS (
    SELECT 1 FROM projects 
    WHERE projects.id = project_roles.project_id 
    AND (projects.user_id = auth.uid() OR projects.pm_po_id = auth.uid())
  )
);

-- Update projects policies to include PM/PO and team members
DROP POLICY IF EXISTS "projects_select" ON public.projects;

CREATE POLICY "projects_select"
ON public.projects
FOR SELECT
TO public
USING (
  has_role(auth.uid(), 'admin'::app_role) 
  OR auth.uid() = user_id
  OR auth.uid() = pm_po_id
  OR is_project_member(id, auth.uid())
);

-- Update policies for related tables to use the new function
-- project_team_members
DROP POLICY IF EXISTS "Users can view team members of their projects" ON public.project_team_members;
DROP POLICY IF EXISTS "Users can manage team members of their projects" ON public.project_team_members;

CREATE POLICY "Users can view team members of their projects"
ON public.project_team_members
FOR SELECT
TO public
USING (
  has_role(auth.uid(), 'admin'::app_role)
  OR is_project_member(project_id, auth.uid())
);

CREATE POLICY "Users can manage team members of their projects"
ON public.project_team_members
FOR ALL
TO public
USING (
  has_role(auth.uid(), 'admin'::app_role)
  OR EXISTS (
    SELECT 1 FROM projects 
    WHERE projects.id = project_team_members.project_id 
    AND (projects.user_id = auth.uid() OR projects.pm_po_id = auth.uid())
  )
);

-- project_stages
DROP POLICY IF EXISTS "All users can view project stages" ON public.project_stages;

CREATE POLICY "All users can view project stages"
ON public.project_stages
FOR SELECT
TO authenticated
USING (
  is_project_member(project_id, auth.uid())
  OR has_role(auth.uid(), 'admin'::app_role)
);

-- project_scope_areas
DROP POLICY IF EXISTS "Users can view scope areas of their projects" ON public.project_scope_areas;
DROP POLICY IF EXISTS "Users can manage scope areas of their projects" ON public.project_scope_areas;

CREATE POLICY "Users can view scope areas of their projects"
ON public.project_scope_areas
FOR SELECT
TO public
USING (
  has_role(auth.uid(), 'admin'::app_role)
  OR is_project_member(project_id, auth.uid())
);

CREATE POLICY "Users can manage scope areas of their projects"
ON public.project_scope_areas
FOR ALL
TO public
USING (
  has_role(auth.uid(), 'admin'::app_role)
  OR EXISTS (
    SELECT 1 FROM projects 
    WHERE projects.id = project_scope_areas.project_id 
    AND (projects.user_id = auth.uid() OR projects.pm_po_id = auth.uid())
  )
);

-- project_priorities
DROP POLICY IF EXISTS "Users can view priorities of their projects" ON public.project_priorities;
DROP POLICY IF EXISTS "Users can manage priorities of their projects" ON public.project_priorities;

CREATE POLICY "Users can view priorities of their projects"
ON public.project_priorities
FOR SELECT
TO public
USING (
  has_role(auth.uid(), 'admin'::app_role)
  OR is_project_member(project_id, auth.uid())
);

CREATE POLICY "Users can manage priorities of their projects"
ON public.project_priorities
FOR ALL
TO public
USING (
  has_role(auth.uid(), 'admin'::app_role)
  OR EXISTS (
    SELECT 1 FROM projects 
    WHERE projects.id = project_priorities.project_id 
    AND (projects.user_id = auth.uid() OR projects.pm_po_id = auth.uid())
  )
);

-- project_objectives
DROP POLICY IF EXISTS "Users can view objectives of their projects" ON public.project_objectives;
DROP POLICY IF EXISTS "Users can manage objectives of their projects" ON public.project_objectives;

CREATE POLICY "Users can view objectives of their projects"
ON public.project_objectives
FOR SELECT
TO public
USING (
  has_role(auth.uid(), 'admin'::app_role)
  OR is_project_member(project_id, auth.uid())
);

CREATE POLICY "Users can manage objectives of their projects"
ON public.project_objectives
FOR ALL
TO public
USING (
  has_role(auth.uid(), 'admin'::app_role)
  OR EXISTS (
    SELECT 1 FROM projects 
    WHERE projects.id = project_objectives.project_id 
    AND (projects.user_id = auth.uid() OR projects.pm_po_id = auth.uid())
  )
);

-- project_preferences
DROP POLICY IF EXISTS "Users can view preferences of their projects" ON public.project_preferences;
DROP POLICY IF EXISTS "Users can manage preferences of their projects" ON public.project_preferences;

CREATE POLICY "Users can view preferences of their projects"
ON public.project_preferences
FOR SELECT
TO public
USING (
  has_role(auth.uid(), 'admin'::app_role)
  OR is_project_member(project_id, auth.uid())
);

CREATE POLICY "Users can manage preferences of their projects"
ON public.project_preferences
FOR ALL
TO public
USING (
  has_role(auth.uid(), 'admin'::app_role)
  OR EXISTS (
    SELECT 1 FROM projects 
    WHERE projects.id = project_preferences.project_id 
    AND (projects.user_id = auth.uid() OR projects.pm_po_id = auth.uid())
  )
);

-- project_actions
DROP POLICY IF EXISTS "Users can manage actions for their projects" ON public.project_actions;

CREATE POLICY "Users can view actions for their projects"
ON public.project_actions
FOR SELECT
TO public
USING (
  has_role(auth.uid(), 'admin'::app_role)
  OR is_project_member(project_id, auth.uid())
);

CREATE POLICY "Users can manage actions for their projects"
ON public.project_actions
FOR ALL
TO public
USING (
  has_role(auth.uid(), 'admin'::app_role)
  OR EXISTS (
    SELECT 1 FROM projects 
    WHERE projects.id = project_actions.project_id 
    AND (projects.user_id = auth.uid() OR projects.pm_po_id = auth.uid())
  )
);

-- agent_documents
DROP POLICY IF EXISTS "Users can manage documents for their projects" ON public.agent_documents;

CREATE POLICY "Users can view documents for their projects"
ON public.agent_documents
FOR SELECT
TO public
USING (
  has_role(auth.uid(), 'admin'::app_role)
  OR is_project_member(project_id, auth.uid())
);

CREATE POLICY "Users can manage documents for their projects"
ON public.agent_documents
FOR ALL
TO public
USING (
  has_role(auth.uid(), 'admin'::app_role)
  OR EXISTS (
    SELECT 1 FROM projects 
    WHERE projects.id = agent_documents.project_id 
    AND (projects.user_id = auth.uid() OR projects.pm_po_id = auth.uid())
  )
);

-- agent_chat_messages
DROP POLICY IF EXISTS "Users can manage chat messages for their projects" ON public.agent_chat_messages;

CREATE POLICY "Users can view chat messages for their projects"
ON public.agent_chat_messages
FOR SELECT
TO public
USING (
  has_role(auth.uid(), 'admin'::app_role)
  OR is_project_member(project_id, auth.uid())
);

CREATE POLICY "Users can manage chat messages for their projects"
ON public.agent_chat_messages
FOR ALL
TO public
USING (
  has_role(auth.uid(), 'admin'::app_role)
  OR is_project_member(project_id, auth.uid())
);