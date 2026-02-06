-- Create table for chat conversations/sessions
CREATE TABLE public.knowledge_chat_sessions (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id uuid NOT NULL,
  session_id text NOT NULL UNIQUE,
  title text NOT NULL DEFAULT 'New Chat',
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);

-- Create index for faster queries
CREATE INDEX idx_knowledge_chat_sessions_user_id ON public.knowledge_chat_sessions(user_id);
CREATE INDEX idx_knowledge_chat_sessions_session_id ON public.knowledge_chat_sessions(session_id);

-- Enable RLS
ALTER TABLE public.knowledge_chat_sessions ENABLE ROW LEVEL SECURITY;

-- RLS Policies
CREATE POLICY "Users can view their own chat sessions"
ON public.knowledge_chat_sessions
FOR SELECT
USING (auth.uid() = user_id);

CREATE POLICY "Users can create their own chat sessions"
ON public.knowledge_chat_sessions
FOR INSERT
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own chat sessions"
ON public.knowledge_chat_sessions
FOR UPDATE
USING (auth.uid() = user_id);

CREATE POLICY "Users can delete their own chat sessions"
ON public.knowledge_chat_sessions
FOR DELETE
USING (auth.uid() = user_id);

-- Admins can manage all
CREATE POLICY "Admins can manage all chat sessions"
ON public.knowledge_chat_sessions
FOR ALL
USING (has_role(auth.uid(), 'admin'::app_role));

-- Trigger for updated_at
CREATE TRIGGER update_knowledge_chat_sessions_updated_at
BEFORE UPDATE ON public.knowledge_chat_sessions
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();