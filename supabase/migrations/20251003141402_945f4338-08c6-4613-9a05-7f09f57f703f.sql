-- Drop and recreate RLS policies for all project-related tables to include project_roles check

-- project_team_members
DROP POLICY IF EXISTS "Users can view team members of their projects" ON public.project_team_members;
DROP POLICY IF EXISTS "Users can manage team members of their projects" ON public.project_team_members;

CREATE POLICY "Users can view team members of their projects"
ON public.project_team_members
FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM public.projects
    WHERE projects.id = project_team_members.project_id
    AND projects.user_id = auth.uid()
  )
  OR EXISTS (
    SELECT 1 FROM public.project_roles
    WHERE project_roles.project_id = project_team_members.project_id
    AND project_roles.user_id = auth.uid()
  )
);

CREATE POLICY "Users can manage team members of their projects"
ON public.project_team_members
FOR ALL
USING (
  EXISTS (
    SELECT 1 FROM public.projects
    WHERE projects.id = project_team_members.project_id
    AND projects.user_id = auth.uid()
  )
  OR EXISTS (
    SELECT 1 FROM public.project_roles
    WHERE project_roles.project_id = project_team_members.project_id
    AND project_roles.user_id = auth.uid()
  )
);

-- project_stages
DROP POLICY IF EXISTS "Users can view stages of their projects" ON public.project_stages;
DROP POLICY IF EXISTS "Users can manage stages of their projects" ON public.project_stages;

CREATE POLICY "Users can view stages of their projects"
ON public.project_stages
FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM public.projects
    WHERE projects.id = project_stages.project_id
    AND projects.user_id = auth.uid()
  )
  OR EXISTS (
    SELECT 1 FROM public.project_roles
    WHERE project_roles.project_id = project_stages.project_id
    AND project_roles.user_id = auth.uid()
  )
);

CREATE POLICY "Users can manage stages of their projects"
ON public.project_stages
FOR ALL
USING (
  EXISTS (
    SELECT 1 FROM public.projects
    WHERE projects.id = project_stages.project_id
    AND projects.user_id = auth.uid()
  )
  OR EXISTS (
    SELECT 1 FROM public.project_roles
    WHERE project_roles.project_id = project_stages.project_id
    AND project_roles.user_id = auth.uid()
  )
);

-- project_objectives
DROP POLICY IF EXISTS "Users can view objectives of their projects" ON public.project_objectives;
DROP POLICY IF EXISTS "Users can manage objectives of their projects" ON public.project_objectives;

CREATE POLICY "Users can view objectives of their projects"
ON public.project_objectives
FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM public.projects
    WHERE projects.id = project_objectives.project_id
    AND projects.user_id = auth.uid()
  )
  OR EXISTS (
    SELECT 1 FROM public.project_roles
    WHERE project_roles.project_id = project_objectives.project_id
    AND project_roles.user_id = auth.uid()
  )
);

CREATE POLICY "Users can manage objectives of their projects"
ON public.project_objectives
FOR ALL
USING (
  EXISTS (
    SELECT 1 FROM public.projects
    WHERE projects.id = project_objectives.project_id
    AND projects.user_id = auth.uid()
  )
  OR EXISTS (
    SELECT 1 FROM public.project_roles
    WHERE project_roles.project_id = project_objectives.project_id
    AND project_roles.user_id = auth.uid()
  )
);

-- project_scope_areas
DROP POLICY IF EXISTS "Users can view scope areas of their projects" ON public.project_scope_areas;
DROP POLICY IF EXISTS "Users can manage scope areas of their projects" ON public.project_scope_areas;

CREATE POLICY "Users can view scope areas of their projects"
ON public.project_scope_areas
FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM public.projects
    WHERE projects.id = project_scope_areas.project_id
    AND projects.user_id = auth.uid()
  )
  OR EXISTS (
    SELECT 1 FROM public.project_roles
    WHERE project_roles.project_id = project_scope_areas.project_id
    AND project_roles.user_id = auth.uid()
  )
);

CREATE POLICY "Users can manage scope areas of their projects"
ON public.project_scope_areas
FOR ALL
USING (
  EXISTS (
    SELECT 1 FROM public.projects
    WHERE projects.id = project_scope_areas.project_id
    AND projects.user_id = auth.uid()
  )
  OR EXISTS (
    SELECT 1 FROM public.project_roles
    WHERE project_roles.project_id = project_scope_areas.project_id
    AND project_roles.user_id = auth.uid()
  )
);

-- project_priorities
DROP POLICY IF EXISTS "Users can view priorities of their projects" ON public.project_priorities;
DROP POLICY IF EXISTS "Users can manage priorities of their projects" ON public.project_priorities;

CREATE POLICY "Users can view priorities of their projects"
ON public.project_priorities
FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM public.projects
    WHERE projects.id = project_priorities.project_id
    AND projects.user_id = auth.uid()
  )
  OR EXISTS (
    SELECT 1 FROM public.project_roles
    WHERE project_roles.project_id = project_priorities.project_id
    AND project_roles.user_id = auth.uid()
  )
);

CREATE POLICY "Users can manage priorities of their projects"
ON public.project_priorities
FOR ALL
USING (
  EXISTS (
    SELECT 1 FROM public.projects
    WHERE projects.id = project_priorities.project_id
    AND projects.user_id = auth.uid()
  )
  OR EXISTS (
    SELECT 1 FROM public.project_roles
    WHERE project_roles.project_id = project_priorities.project_id
    AND project_roles.user_id = auth.uid()
  )
);

-- project_preferences
DROP POLICY IF EXISTS "Users can view preferences of their projects" ON public.project_preferences;
DROP POLICY IF EXISTS "Users can manage preferences of their projects" ON public.project_preferences;

CREATE POLICY "Users can view preferences of their projects"
ON public.project_preferences
FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM public.projects
    WHERE projects.id = project_preferences.project_id
    AND projects.user_id = auth.uid()
  )
  OR EXISTS (
    SELECT 1 FROM public.project_roles
    WHERE project_roles.project_id = project_preferences.project_id
    AND project_roles.user_id = auth.uid()
  )
);

CREATE POLICY "Users can manage preferences of their projects"
ON public.project_preferences
FOR ALL
USING (
  EXISTS (
    SELECT 1 FROM public.projects
    WHERE projects.id = project_preferences.project_id
    AND projects.user_id = auth.uid()
  )
  OR EXISTS (
    SELECT 1 FROM public.project_roles
    WHERE project_roles.project_id = project_preferences.project_id
    AND project_roles.user_id = auth.uid()
  )
);

-- documents
DROP POLICY IF EXISTS "Users can view their project documents" ON public.documents;
DROP POLICY IF EXISTS "Users can insert documents for their projects" ON public.documents;
DROP POLICY IF EXISTS "Users can update their project documents" ON public.documents;
DROP POLICY IF EXISTS "Users can delete their project documents" ON public.documents;

CREATE POLICY "Users can view their project documents"
ON public.documents
FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM public.projects
    WHERE projects.id = documents.project_id
    AND projects.user_id = auth.uid()
  )
  OR EXISTS (
    SELECT 1 FROM public.project_roles
    WHERE project_roles.project_id = documents.project_id
    AND project_roles.user_id = auth.uid()
  )
);

CREATE POLICY "Users can insert documents for their projects"
ON public.documents
FOR INSERT
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.projects
    WHERE projects.id = documents.project_id
    AND projects.user_id = auth.uid()
  )
  OR EXISTS (
    SELECT 1 FROM public.project_roles
    WHERE project_roles.project_id = documents.project_id
    AND project_roles.user_id = auth.uid()
  )
);

CREATE POLICY "Users can update their project documents"
ON public.documents
FOR UPDATE
USING (
  EXISTS (
    SELECT 1 FROM public.projects
    WHERE projects.id = documents.project_id
    AND projects.user_id = auth.uid()
  )
  OR EXISTS (
    SELECT 1 FROM public.project_roles
    WHERE project_roles.project_id = documents.project_id
    AND project_roles.user_id = auth.uid()
  )
);

CREATE POLICY "Users can delete their project documents"
ON public.documents
FOR DELETE
USING (
  EXISTS (
    SELECT 1 FROM public.projects
    WHERE projects.id = documents.project_id
    AND projects.user_id = auth.uid()
  )
  OR EXISTS (
    SELECT 1 FROM public.project_roles
    WHERE project_roles.project_id = documents.project_id
    AND project_roles.user_id = auth.uid()
  )
);

-- agent_documents
DROP POLICY IF EXISTS "Users can manage documents for their projects" ON public.agent_documents;

CREATE POLICY "Users can manage documents for their projects"
ON public.agent_documents
FOR ALL
USING (
  EXISTS (
    SELECT 1 FROM public.projects
    WHERE projects.id = agent_documents.project_id
    AND projects.user_id = auth.uid()
  )
  OR EXISTS (
    SELECT 1 FROM public.project_roles
    WHERE project_roles.project_id = agent_documents.project_id
    AND project_roles.user_id = auth.uid()
  )
);

-- project_uploaded_documents
DROP POLICY IF EXISTS "Usuários podem gerenciar documentos de seus projetos" ON public.project_uploaded_documents;

CREATE POLICY "Usuários podem gerenciar documentos de seus projetos"
ON public.project_uploaded_documents
FOR ALL
USING (
  EXISTS (
    SELECT 1 FROM public.projects
    WHERE projects.id = project_uploaded_documents.project_id
    AND projects.user_id = auth.uid()
  )
  OR EXISTS (
    SELECT 1 FROM public.project_roles
    WHERE project_roles.project_id = project_uploaded_documents.project_id
    AND project_roles.user_id = auth.uid()
  )
);

-- project_agents
DROP POLICY IF EXISTS "Users can view project agents for their projects" ON public.project_agents;
DROP POLICY IF EXISTS "Users can manage project agents for their projects" ON public.project_agents;

CREATE POLICY "Users can view project agents for their projects"
ON public.project_agents
FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM public.projects
    WHERE projects.id = project_agents.project_id
    AND projects.user_id = auth.uid()
  )
  OR EXISTS (
    SELECT 1 FROM public.project_roles
    WHERE project_roles.project_id = project_agents.project_id
    AND project_roles.user_id = auth.uid()
  )
);

CREATE POLICY "Users can manage project agents for their projects"
ON public.project_agents
FOR ALL
USING (
  EXISTS (
    SELECT 1 FROM public.projects
    WHERE projects.id = project_agents.project_id
    AND projects.user_id = auth.uid()
  )
  OR EXISTS (
    SELECT 1 FROM public.project_roles
    WHERE project_roles.project_id = project_agents.project_id
    AND project_roles.user_id = auth.uid()
  )
);

-- project_actions
DROP POLICY IF EXISTS "Users can manage actions for their projects" ON public.project_actions;

CREATE POLICY "Users can manage actions for their projects"
ON public.project_actions
FOR ALL
USING (
  EXISTS (
    SELECT 1 FROM public.projects
    WHERE projects.id = project_actions.project_id
    AND projects.user_id = auth.uid()
  )
  OR EXISTS (
    SELECT 1 FROM public.project_roles
    WHERE project_roles.project_id = project_actions.project_id
    AND project_roles.user_id = auth.uid()
  )
);

-- kanban
DROP POLICY IF EXISTS "Users can manage kanbans for their projects" ON public.kanban;

CREATE POLICY "Users can manage kanbans for their projects"
ON public.kanban
FOR ALL
USING (
  EXISTS (
    SELECT 1 FROM public.projects
    WHERE projects.id = kanban.project_id
    AND projects.user_id = auth.uid()
  )
  OR EXISTS (
    SELECT 1 FROM public.project_roles
    WHERE project_roles.project_id = kanban.project_id
    AND project_roles.user_id = auth.uid()
  )
);

-- mind_maps
DROP POLICY IF EXISTS "Users can view mind maps for their projects" ON public.mind_maps;
DROP POLICY IF EXISTS "Users can create mind maps for their projects" ON public.mind_maps;
DROP POLICY IF EXISTS "Users can update mind maps for their projects" ON public.mind_maps;
DROP POLICY IF EXISTS "Users can delete mind maps for their projects" ON public.mind_maps;

CREATE POLICY "Users can view mind maps for their projects"
ON public.mind_maps
FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM public.projects
    WHERE projects.id = mind_maps.project_id
    AND projects.user_id = auth.uid()
  )
  OR EXISTS (
    SELECT 1 FROM public.project_roles
    WHERE project_roles.project_id = mind_maps.project_id
    AND project_roles.user_id = auth.uid()
  )
);

CREATE POLICY "Users can create mind maps for their projects"
ON public.mind_maps
FOR INSERT
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.projects
    WHERE projects.id = mind_maps.project_id
    AND projects.user_id = auth.uid()
  )
  OR EXISTS (
    SELECT 1 FROM public.project_roles
    WHERE project_roles.project_id = mind_maps.project_id
    AND project_roles.user_id = auth.uid()
  )
);

CREATE POLICY "Users can update mind maps for their projects"
ON public.mind_maps
FOR UPDATE
USING (
  EXISTS (
    SELECT 1 FROM public.projects
    WHERE projects.id = mind_maps.project_id
    AND projects.user_id = auth.uid()
  )
  OR EXISTS (
    SELECT 1 FROM public.project_roles
    WHERE project_roles.project_id = mind_maps.project_id
    AND project_roles.user_id = auth.uid()
  )
);

CREATE POLICY "Users can delete mind maps for their projects"
ON public.mind_maps
FOR DELETE
USING (
  EXISTS (
    SELECT 1 FROM public.projects
    WHERE projects.id = mind_maps.project_id
    AND projects.user_id = auth.uid()
  )
  OR EXISTS (
    SELECT 1 FROM public.project_roles
    WHERE project_roles.project_id = mind_maps.project_id
    AND project_roles.user_id = auth.uid()
  )
);

-- agent_chat_messages
DROP POLICY IF EXISTS "Users can manage chat messages for their projects" ON public.agent_chat_messages;

CREATE POLICY "Users can manage chat messages for their projects"
ON public.agent_chat_messages
FOR ALL
USING (
  EXISTS (
    SELECT 1 FROM public.projects
    WHERE projects.id = agent_chat_messages.project_id
    AND projects.user_id = auth.uid()
  )
  OR EXISTS (
    SELECT 1 FROM public.project_roles
    WHERE project_roles.project_id = agent_chat_messages.project_id
    AND project_roles.user_id = auth.uid()
  )
);

-- stage_completion_requests
DROP POLICY IF EXISTS "Users can view requests for their projects" ON public.stage_completion_requests;
DROP POLICY IF EXISTS "Users can create requests for their projects" ON public.stage_completion_requests;
DROP POLICY IF EXISTS "Project owners can update completion requests" ON public.stage_completion_requests;

CREATE POLICY "Users can view requests for their projects"
ON public.stage_completion_requests
FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM public.projects
    WHERE projects.id = stage_completion_requests.project_id
    AND projects.user_id = auth.uid()
  )
  OR EXISTS (
    SELECT 1 FROM public.project_roles
    WHERE project_roles.project_id = stage_completion_requests.project_id
    AND project_roles.user_id = auth.uid()
  )
  OR has_role(auth.uid(), 'admin')
);

CREATE POLICY "Users can create requests for their projects"
ON public.stage_completion_requests
FOR INSERT
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.projects
    WHERE projects.id = stage_completion_requests.project_id
    AND projects.user_id = auth.uid()
  )
  OR EXISTS (
    SELECT 1 FROM public.project_roles
    WHERE project_roles.project_id = stage_completion_requests.project_id
    AND project_roles.user_id = auth.uid()
  )
);

CREATE POLICY "Project owners can update completion requests"
ON public.stage_completion_requests
FOR UPDATE
USING (
  EXISTS (
    SELECT 1 FROM public.projects
    WHERE projects.id = stage_completion_requests.project_id
    AND projects.user_id = auth.uid()
  )
  OR EXISTS (
    SELECT 1 FROM public.project_roles
    WHERE project_roles.project_id = stage_completion_requests.project_id
    AND project_roles.user_id = auth.uid()
  )
);