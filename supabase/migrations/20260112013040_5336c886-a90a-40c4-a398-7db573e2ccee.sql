-- Add unique constraint for upsert to work
ALTER TABLE public.ai_rate_limit_tracker
ADD CONSTRAINT ai_rate_limit_tracker_minute_bucket_key UNIQUE (minute_bucket);

-- Cleanup old rate limit records (keep only last hour)
CREATE OR REPLACE FUNCTION public.cleanup_old_rate_limits()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  DELETE FROM public.ai_rate_limit_tracker
  WHERE minute_bucket < NOW() - INTERVAL '1 hour';
END;
$$;

-- Cleanup old queue items (keep only last 7 days of completed/failed)
CREATE OR REPLACE FUNCTION public.cleanup_old_queue_items()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  DELETE FROM public.ai_request_queue
  WHERE status IN ('completed', 'failed')
  AND completed_at < NOW() - INTERVAL '7 days';
END;
$$;