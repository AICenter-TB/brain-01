-- Create table for agent chat messages
CREATE TABLE IF NOT EXISTS public.agent_chat_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  agent_id UUID NOT NULL REFERENCES public.agents(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
  content TEXT NOT NULL,
  selected_documents UUID[] DEFAULT ARRAY[]::UUID[],
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Enable RLS
ALTER TABLE public.agent_chat_messages ENABLE ROW LEVEL SECURITY;

-- RLS Policies
CREATE POLICY "Users can manage chat messages for their projects"
  ON public.agent_chat_messages
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.projects
      WHERE projects.id = agent_chat_messages.project_id
      AND projects.user_id = auth.uid()
    )
  );

-- Index for better query performance
CREATE INDEX idx_agent_chat_messages_project_agent ON public.agent_chat_messages(project_id, agent_id, created_at DESC);