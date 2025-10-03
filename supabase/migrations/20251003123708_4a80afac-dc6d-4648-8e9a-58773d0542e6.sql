-- Create message blocks table (grupos de mensagens)
CREATE TABLE public.message_blocks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  color TEXT DEFAULT '#6366f1',
  icon TEXT DEFAULT 'message-circle',
  position_x FLOAT DEFAULT 0,
  position_y FLOAT DEFAULT 0,
  is_general BOOLEAN DEFAULT false,
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Create message block members table
CREATE TABLE public.message_block_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  block_id UUID NOT NULL REFERENCES public.message_blocks(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  added_by UUID REFERENCES auth.users(id),
  joined_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(block_id, user_id)
);

-- Create messages table
CREATE TABLE public.messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  block_id UUID NOT NULL REFERENCES public.message_blocks(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  content TEXT NOT NULL,
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Create message embeddings table for semantic search
CREATE TABLE public.message_embeddings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  message_id UUID NOT NULL REFERENCES public.messages(id) ON DELETE CASCADE,
  embedding vector(1536),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Create message notifications table
CREATE TABLE public.message_notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  message_id UUID NOT NULL REFERENCES public.messages(id) ON DELETE CASCADE,
  block_id UUID NOT NULL REFERENCES public.message_blocks(id) ON DELETE CASCADE,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(user_id, message_id)
);

-- Enable RLS
ALTER TABLE public.message_blocks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.message_block_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.message_embeddings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.message_notifications ENABLE ROW LEVEL SECURITY;

-- RLS Policies for message_blocks
CREATE POLICY "Users can view blocks of their projects"
  ON public.message_blocks FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.projects
      WHERE projects.id = message_blocks.project_id
      AND projects.user_id = auth.uid()
    )
  );

CREATE POLICY "Users can manage blocks of their projects"
  ON public.message_blocks FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.projects
      WHERE projects.id = message_blocks.project_id
      AND projects.user_id = auth.uid()
    )
  );

-- RLS Policies for message_block_members
CREATE POLICY "Users can view members of their project blocks"
  ON public.message_block_members FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.message_blocks
      JOIN public.projects ON projects.id = message_blocks.project_id
      WHERE message_blocks.id = message_block_members.block_id
      AND projects.user_id = auth.uid()
    )
  );

CREATE POLICY "Users can manage members of their project blocks"
  ON public.message_block_members FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.message_blocks
      JOIN public.projects ON projects.id = message_blocks.project_id
      WHERE message_blocks.id = message_block_members.block_id
      AND projects.user_id = auth.uid()
    )
  );

-- RLS Policies for messages
CREATE POLICY "Users can view messages in blocks they are members of"
  ON public.messages FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.message_block_members
      WHERE message_block_members.block_id = messages.block_id
      AND message_block_members.user_id = auth.uid()
    )
  );

CREATE POLICY "Users can insert messages in blocks they are members of"
  ON public.messages FOR INSERT
  WITH CHECK (
    auth.uid() = user_id AND
    EXISTS (
      SELECT 1 FROM public.message_block_members
      WHERE message_block_members.block_id = messages.block_id
      AND message_block_members.user_id = auth.uid()
    )
  );

-- RLS Policies for message_embeddings
CREATE POLICY "Users can view embeddings of their messages"
  ON public.message_embeddings FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.messages
      JOIN public.message_block_members ON message_block_members.block_id = messages.block_id
      WHERE messages.id = message_embeddings.message_id
      AND message_block_members.user_id = auth.uid()
    )
  );

-- RLS Policies for message_notifications
CREATE POLICY "Users can view their own notifications"
  ON public.message_notifications FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can update their own notifications"
  ON public.message_notifications FOR UPDATE
  USING (auth.uid() = user_id);

-- Create indexes
CREATE INDEX idx_message_blocks_project ON public.message_blocks(project_id);
CREATE INDEX idx_message_block_members_block ON public.message_block_members(block_id);
CREATE INDEX idx_message_block_members_user ON public.message_block_members(user_id);
CREATE INDEX idx_messages_block ON public.messages(block_id);
CREATE INDEX idx_messages_user ON public.messages(user_id);
CREATE INDEX idx_messages_created ON public.messages(created_at DESC);
CREATE INDEX idx_message_notifications_user ON public.message_notifications(user_id);
CREATE INDEX idx_message_notifications_read ON public.message_notifications(read_at);

-- Create trigger for updated_at
CREATE TRIGGER update_message_blocks_updated_at
  BEFORE UPDATE ON public.message_blocks
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_messages_updated_at
  BEFORE UPDATE ON public.messages
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();