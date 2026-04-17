-- Add ownership and project context to STAGES (block templates)
ALTER TABLE public.stages
  ADD COLUMN IF NOT EXISTS created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS project_id uuid REFERENCES public.projects(id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS idx_stages_created_by ON public.stages(created_by);
CREATE INDEX IF NOT EXISTS idx_stages_project_id ON public.stages(project_id);

-- Add ownership and project context to AGENTS (task templates)
ALTER TABLE public.agents
  ADD COLUMN IF NOT EXISTS created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS project_id uuid REFERENCES public.projects(id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS idx_agents_created_by ON public.agents(created_by);
CREATE INDEX IF NOT EXISTS idx_agents_project_id ON public.agents(project_id);

-- Refine RLS for AGENTS so creators can manage their own project-scoped agents
DROP POLICY IF EXISTS "Creators can manage their project agents" ON public.agents;
CREATE POLICY "Creators can manage their project agents"
ON public.agents
FOR ALL
TO authenticated
USING (
  created_by = auth.uid()
  AND project_id IS NOT NULL
)
WITH CHECK (
  created_by = auth.uid()
  AND project_id IS NOT NULL
);

-- Refine RLS for STAGES so creators can manage their own project-scoped blocks
-- (only add if stages has RLS enabled — keeping policy idempotent)
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE c.relname = 'stages' AND n.nspname = 'public' AND c.relrowsecurity = true
  ) THEN
    DROP POLICY IF EXISTS "Creators can manage their project blocks" ON public.stages;
    CREATE POLICY "Creators can manage their project blocks"
    ON public.stages
    FOR ALL
    TO authenticated
    USING (
      created_by = auth.uid()
      AND project_id IS NOT NULL
    )
    WITH CHECK (
      created_by = auth.uid()
      AND project_id IS NOT NULL
    );
  END IF;
END $$;