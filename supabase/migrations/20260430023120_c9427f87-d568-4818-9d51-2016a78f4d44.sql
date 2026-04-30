-- Support Chat: persist conversations between users and the IA Center support assistant
CREATE TABLE public.support_chat_messages (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('user', 'assistant', 'system')),
  content TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

CREATE INDEX idx_support_chat_messages_user_created
  ON public.support_chat_messages (user_id, created_at);

ALTER TABLE public.support_chat_messages ENABLE ROW LEVEL SECURITY;

-- Users only see and write their own messages
CREATE POLICY "Users can view their own support chat messages"
ON public.support_chat_messages
FOR SELECT
USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own support chat messages"
ON public.support_chat_messages
FOR INSERT
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete their own support chat messages"
ON public.support_chat_messages
FOR DELETE
USING (auth.uid() = user_id);

-- Admins can view all support chat messages
CREATE POLICY "Admins can view all support chat messages"
ON public.support_chat_messages
FOR SELECT
USING (public.has_role(auth.uid(), 'admin'::public.app_role));