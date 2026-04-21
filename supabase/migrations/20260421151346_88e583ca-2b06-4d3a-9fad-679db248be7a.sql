-- Tabela para slides livres (sem vínculo com projeto)
CREATE TABLE public.standalone_slides (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id uuid NOT NULL,
  title text NOT NULL DEFAULT 'Untitled Presentation',
  prompt text NOT NULL,
  slides jsonb NOT NULL DEFAULT '[]'::jsonb,
  custom_prompt text,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);

-- Habilitar RLS
ALTER TABLE public.standalone_slides ENABLE ROW LEVEL SECURITY;

-- Políticas: cada usuário gerencia somente os próprios slides
CREATE POLICY "Users can view their own standalone slides"
  ON public.standalone_slides FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can create their own standalone slides"
  ON public.standalone_slides FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own standalone slides"
  ON public.standalone_slides FOR UPDATE
  USING (auth.uid() = user_id);

CREATE POLICY "Users can delete their own standalone slides"
  ON public.standalone_slides FOR DELETE
  USING (auth.uid() = user_id);

-- Admins gerenciam todos
CREATE POLICY "Admins can manage all standalone slides"
  ON public.standalone_slides FOR ALL
  USING (has_role(auth.uid(), 'admin'::app_role))
  WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

-- Trigger de atualização automática
CREATE TRIGGER update_standalone_slides_updated_at
  BEFORE UPDATE ON public.standalone_slides
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

-- Índice para queries por usuário
CREATE INDEX idx_standalone_slides_user_id ON public.standalone_slides(user_id);
CREATE INDEX idx_standalone_slides_created_at ON public.standalone_slides(created_at DESC);