-- Create AI request queue table
CREATE TABLE public.ai_request_queue (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  function_type TEXT NOT NULL, -- 'chat', 'embedding', 'agent-response', etc.
  function_name TEXT NOT NULL, -- nome da edge function a chamar
  payload JSONB NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'pending', -- pending, processing, completed, failed
  priority INTEGER NOT NULL DEFAULT 5, -- 1 = urgente, 10 = baixa
  attempts INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 3,
  result JSONB,
  error TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  started_at TIMESTAMP WITH TIME ZONE,
  completed_at TIMESTAMP WITH TIME ZONE,
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Index for efficient queue processing
CREATE INDEX idx_ai_queue_status_priority ON public.ai_request_queue(status, priority, created_at);
CREATE INDEX idx_ai_queue_user_id ON public.ai_request_queue(user_id);

-- Enable RLS
ALTER TABLE public.ai_request_queue ENABLE ROW LEVEL SECURITY;

-- Users can see their own queue items
CREATE POLICY "Users can view their own queue items"
ON public.ai_request_queue
FOR SELECT
USING (auth.uid() = user_id);

-- Users can insert their own queue items
CREATE POLICY "Users can insert their own queue items"
ON public.ai_request_queue
FOR INSERT
WITH CHECK (auth.uid() = user_id);

-- Service role can do everything (for worker)
CREATE POLICY "Service role full access"
ON public.ai_request_queue
FOR ALL
USING (auth.jwt() ->> 'role' = 'service_role');

-- Enable realtime for this table
ALTER PUBLICATION supabase_realtime ADD TABLE public.ai_request_queue;

-- Trigger for updated_at
CREATE TRIGGER update_ai_request_queue_updated_at
BEFORE UPDATE ON public.ai_request_queue
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- Rate limit tracking table
CREATE TABLE public.ai_rate_limit_tracker (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  minute_bucket TIMESTAMP WITH TIME ZONE NOT NULL,
  request_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Index for quick lookups
CREATE INDEX idx_rate_limit_minute ON public.ai_rate_limit_tracker(minute_bucket);

-- Allow service role only
ALTER TABLE public.ai_rate_limit_tracker ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Service role only for rate tracker"
ON public.ai_rate_limit_tracker
FOR ALL
USING (auth.jwt() ->> 'role' = 'service_role');