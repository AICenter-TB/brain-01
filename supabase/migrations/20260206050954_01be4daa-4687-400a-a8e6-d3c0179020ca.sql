-- Create table to persist Knowledge Chat messages per session
CREATE TABLE IF NOT EXISTS public.knowledge_chat_messages (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  session_id TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
  content TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Helpful index for history loading
CREATE INDEX IF NOT EXISTS idx_knowledge_chat_messages_user_session_created
  ON public.knowledge_chat_messages (user_id, session_id, created_at);

-- Enable Row Level Security
ALTER TABLE public.knowledge_chat_messages ENABLE ROW LEVEL SECURITY;

-- RLS policies
DO $$
BEGIN
  -- SELECT
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies 
    WHERE schemaname = 'public'
      AND tablename = 'knowledge_chat_messages'
      AND policyname = 'Users can view their own knowledge chat messages'
  ) THEN
    CREATE POLICY "Users can view their own knowledge chat messages"
    ON public.knowledge_chat_messages
    FOR SELECT
    USING (auth.uid() = user_id);
  END IF;

  -- INSERT
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies 
    WHERE schemaname = 'public'
      AND tablename = 'knowledge_chat_messages'
      AND policyname = 'Users can create their own knowledge chat messages'
  ) THEN
    CREATE POLICY "Users can create their own knowledge chat messages"
    ON public.knowledge_chat_messages
    FOR INSERT
    WITH CHECK (auth.uid() = user_id);
  END IF;

  -- UPDATE (disallow by default for immutability; allow admins only)
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies 
    WHERE schemaname = 'public'
      AND tablename = 'knowledge_chat_messages'
      AND policyname = 'Admins can manage all knowledge chat messages'
  ) THEN
    CREATE POLICY "Admins can manage all knowledge chat messages"
    ON public.knowledge_chat_messages
    FOR ALL
    USING (has_role(auth.uid(), 'admin'::app_role));
  END IF;
END $$;
