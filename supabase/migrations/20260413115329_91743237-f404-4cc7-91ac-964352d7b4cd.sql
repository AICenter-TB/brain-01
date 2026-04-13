
-- Standalone Chat Brain sessions (not tied to a project)
CREATE TABLE public.standalone_chat_sessions (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  agent_id UUID REFERENCES public.agents(id) ON DELETE SET NULL,
  title TEXT NOT NULL DEFAULT 'New Chat',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Messages within standalone chat sessions
CREATE TABLE public.standalone_chat_messages (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  session_id UUID NOT NULL REFERENCES public.standalone_chat_sessions(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('user', 'assistant', 'system')),
  content TEXT NOT NULL,
  attachments JSONB DEFAULT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Indexes
CREATE INDEX idx_standalone_sessions_user ON public.standalone_chat_sessions(user_id);
CREATE INDEX idx_standalone_messages_session ON public.standalone_chat_messages(session_id);

-- RLS
ALTER TABLE public.standalone_chat_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.standalone_chat_messages ENABLE ROW LEVEL SECURITY;

-- Sessions policies
CREATE POLICY "Users manage own sessions" ON public.standalone_chat_sessions
  FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Messages policies (via session ownership)
CREATE POLICY "Users view own session messages" ON public.standalone_chat_messages
  FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.standalone_chat_sessions s
    WHERE s.id = session_id AND s.user_id = auth.uid()
  ));

CREATE POLICY "Users create messages in own sessions" ON public.standalone_chat_messages
  FOR INSERT TO authenticated
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.standalone_chat_sessions s
    WHERE s.id = session_id AND s.user_id = auth.uid()
  ));

CREATE POLICY "Users delete messages in own sessions" ON public.standalone_chat_messages
  FOR DELETE TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.standalone_chat_sessions s
    WHERE s.id = session_id AND s.user_id = auth.uid()
  ));

-- Updated_at trigger for sessions
CREATE TRIGGER update_standalone_sessions_updated_at
  BEFORE UPDATE ON public.standalone_chat_sessions
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();
