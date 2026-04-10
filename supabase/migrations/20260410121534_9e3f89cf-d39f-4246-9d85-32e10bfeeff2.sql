-- Create table for project chat sessions
CREATE TABLE public.project_chat_sessions (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  title text NOT NULL DEFAULT 'New Chat',
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);

-- Create table for project chat messages
CREATE TABLE public.project_chat_messages (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  session_id uuid NOT NULL REFERENCES public.project_chat_sessions(id) ON DELETE CASCADE,
  role text NOT NULL,
  content text NOT NULL,
  attachments jsonb DEFAULT '[]'::jsonb,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.project_chat_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_chat_messages ENABLE ROW LEVEL SECURITY;

-- RLS for sessions
CREATE POLICY "Users can manage their own chat sessions"
ON public.project_chat_sessions FOR ALL
USING (auth.uid() = user_id OR has_role(auth.uid(), 'admin'::app_role))
WITH CHECK (auth.uid() = user_id OR has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Users can view sessions for accessible projects"
ON public.project_chat_sessions FOR SELECT
USING (auth.uid() = user_id OR has_role(auth.uid(), 'admin'::app_role) OR is_project_member(project_id, auth.uid()));

-- RLS for messages
CREATE POLICY "Users can manage messages in their sessions"
ON public.project_chat_messages FOR ALL
USING (
  EXISTS (
    SELECT 1 FROM public.project_chat_sessions
    WHERE id = project_chat_messages.session_id
    AND (user_id = auth.uid() OR has_role(auth.uid(), 'admin'::app_role))
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.project_chat_sessions
    WHERE id = project_chat_messages.session_id
    AND (user_id = auth.uid() OR has_role(auth.uid(), 'admin'::app_role))
  )
);

-- Indexes
CREATE INDEX idx_project_chat_sessions_project ON public.project_chat_sessions(project_id);
CREATE INDEX idx_project_chat_sessions_user ON public.project_chat_sessions(user_id);
CREATE INDEX idx_project_chat_messages_session ON public.project_chat_messages(session_id);

-- Updated_at trigger
CREATE TRIGGER update_project_chat_sessions_updated_at
BEFORE UPDATE ON public.project_chat_sessions
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();