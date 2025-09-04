-- Criar tabelas para o sistema de agentes de marketing

-- Tabela para sessões de marketing
CREATE TABLE public.marketing_sessions (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  title TEXT NOT NULL,
  description TEXT,
  status TEXT NOT NULL DEFAULT 'active', -- active, completed, paused
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Tabela para plannings de marketing
CREATE TABLE public.marketing_plannings (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  session_id UUID NOT NULL REFERENCES marketing_sessions(id) ON DELETE CASCADE,
  content JSONB NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'draft', -- draft, approved, revision_requested
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Tabela para conteúdos gerados (social media, newsletter)
CREATE TABLE public.marketing_contents (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  session_id UUID NOT NULL REFERENCES marketing_sessions(id) ON DELETE CASCADE,
  planning_id UUID REFERENCES marketing_plannings(id) ON DELETE SET NULL,
  type TEXT NOT NULL, -- social_media, newsletter
  platform TEXT, -- instagram, facebook, linkedin, etc (para social media)
  title TEXT NOT NULL,
  content JSONB NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft', -- draft, approved, published, revision_requested
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Tabela para interações entre agentes
CREATE TABLE public.agent_interactions (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  session_id UUID NOT NULL REFERENCES marketing_sessions(id) ON DELETE CASCADE,
  agent_type TEXT NOT NULL, -- supervisor, planning, social_media, newsletter
  message JSONB NOT NULL,
  context JSONB,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Habilitar RLS
ALTER TABLE public.marketing_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.marketing_plannings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.marketing_contents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agent_interactions ENABLE ROW LEVEL SECURITY;

-- Políticas RLS para marketing_sessions
CREATE POLICY "Users can view their own marketing sessions"
ON public.marketing_sessions FOR SELECT
USING (auth.uid() = user_id);

CREATE POLICY "Users can create their own marketing sessions"
ON public.marketing_sessions FOR INSERT
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own marketing sessions"
ON public.marketing_sessions FOR UPDATE
USING (auth.uid() = user_id);

CREATE POLICY "Users can delete their own marketing sessions"
ON public.marketing_sessions FOR DELETE
USING (auth.uid() = user_id);

-- Políticas RLS para marketing_plannings
CREATE POLICY "Users can manage plannings of their marketing sessions"
ON public.marketing_plannings FOR ALL
USING (
  EXISTS (
    SELECT 1 FROM public.marketing_sessions 
    WHERE id = marketing_plannings.session_id 
    AND user_id = auth.uid()
  )
);

-- Políticas RLS para marketing_contents
CREATE POLICY "Users can manage contents of their marketing sessions"
ON public.marketing_contents FOR ALL
USING (
  EXISTS (
    SELECT 1 FROM public.marketing_sessions 
    WHERE id = marketing_contents.session_id 
    AND user_id = auth.uid()
  )
);

-- Políticas RLS para agent_interactions
CREATE POLICY "Users can manage interactions of their marketing sessions"
ON public.agent_interactions FOR ALL
USING (
  EXISTS (
    SELECT 1 FROM public.marketing_sessions 
    WHERE id = agent_interactions.session_id 
    AND user_id = auth.uid()
  )
);

-- Trigger para atualizar updated_at
CREATE TRIGGER update_marketing_sessions_updated_at
BEFORE UPDATE ON public.marketing_sessions
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_marketing_plannings_updated_at
BEFORE UPDATE ON public.marketing_plannings
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_marketing_contents_updated_at
BEFORE UPDATE ON public.marketing_contents
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- Índices para melhor performance
CREATE INDEX idx_marketing_sessions_user_id ON public.marketing_sessions(user_id);
CREATE INDEX idx_marketing_plannings_session_id ON public.marketing_plannings(session_id);
CREATE INDEX idx_marketing_contents_session_id ON public.marketing_contents(session_id);
CREATE INDEX idx_agent_interactions_session_id ON public.agent_interactions(session_id);