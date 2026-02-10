
-- 1. Add is_plus and plus_dependencies to agents table
ALTER TABLE public.agents ADD COLUMN is_plus boolean NOT NULL DEFAULT false;
ALTER TABLE public.agents ADD COLUMN plus_dependencies uuid[] DEFAULT '{}';

-- 2. Create stage_agents pivot table (multiple ordered agents per stage)
CREATE TABLE public.stage_agents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  stage_id uuid NOT NULL REFERENCES public.stages(id) ON DELETE CASCADE,
  agent_id uuid NOT NULL REFERENCES public.agents(id) ON DELETE CASCADE,
  order_index integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(stage_id, agent_id)
);

ALTER TABLE public.stage_agents ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow all for authenticated users" ON public.stage_agents
  FOR ALL USING (true) WITH CHECK (true);

-- 3. Add order_index to stage_categories for ordering methodologies
ALTER TABLE public.stage_categories ADD COLUMN order_index integer NOT NULL DEFAULT 0;

-- 4. Migrate existing stages.agent_id data into stage_agents pivot
INSERT INTO public.stage_agents (stage_id, agent_id, order_index)
SELECT s.id, s.agent_id, 0
FROM public.stages s
WHERE s.agent_id IS NOT NULL
ON CONFLICT (stage_id, agent_id) DO NOTHING;
