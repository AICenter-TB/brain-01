
-- Fix kanban_columns RLS: allow project members (not just owner)
DROP POLICY IF EXISTS "Users can manage columns for their kanbans" ON public.kanban_columns;
CREATE POLICY "Users can manage columns for their kanbans"
ON public.kanban_columns
FOR ALL
USING (
  EXISTS (
    SELECT 1 FROM kanban
    WHERE kanban.id = kanban_columns.kanban_id
    AND is_project_member(kanban.project_id, auth.uid())
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM kanban
    WHERE kanban.id = kanban_columns.kanban_id
    AND is_project_member(kanban.project_id, auth.uid())
  )
);

-- Fix kanban_tasks RLS: allow project members
DROP POLICY IF EXISTS "Users can manage tasks for their kanbans" ON public.kanban_tasks;
CREATE POLICY "Users can manage tasks for their kanbans"
ON public.kanban_tasks
FOR ALL
USING (
  EXISTS (
    SELECT 1 FROM kanban_columns
    JOIN kanban ON kanban.id = kanban_columns.kanban_id
    WHERE kanban_columns.id = kanban_tasks.column_id
    AND is_project_member(kanban.project_id, auth.uid())
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM kanban_columns
    JOIN kanban ON kanban.id = kanban_columns.kanban_id
    WHERE kanban_columns.id = kanban_tasks.column_id
    AND is_project_member(kanban.project_id, auth.uid())
  )
);

-- Fix kanban board RLS too (uses project owner only check for non-admin)
DROP POLICY IF EXISTS "Users can manage kanbans for their projects" ON public.kanban;
CREATE POLICY "Users can manage kanbans for their projects"
ON public.kanban
FOR ALL
USING (is_project_member(project_id, auth.uid()))
WITH CHECK (is_project_member(project_id, auth.uid()));
