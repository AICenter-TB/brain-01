
CREATE TABLE public.moda_slide_jobs (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  moda_job_id TEXT NOT NULL,
  moda_canvas_id TEXT,
  moda_conversation_id TEXT,
  prompt TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  number_of_slides INTEGER,
  model_tier TEXT,
  error TEXT,
  result JSONB,
  exports JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

CREATE INDEX idx_moda_slide_jobs_project ON public.moda_slide_jobs(project_id, created_at DESC);
CREATE INDEX idx_moda_slide_jobs_moda_job ON public.moda_slide_jobs(moda_job_id);

ALTER TABLE public.moda_slide_jobs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users see jobs of their projects"
ON public.moda_slide_jobs FOR SELECT TO authenticated
USING (public.is_project_member(project_id, auth.uid()));

CREATE POLICY "Users insert jobs in accessible projects"
ON public.moda_slide_jobs FOR INSERT TO authenticated
WITH CHECK (auth.uid() = user_id AND public.is_project_member(project_id, auth.uid()));

CREATE POLICY "Users update jobs of their projects"
ON public.moda_slide_jobs FOR UPDATE TO authenticated
USING (public.is_project_member(project_id, auth.uid()));

CREATE POLICY "Users delete jobs of their projects"
ON public.moda_slide_jobs FOR DELETE TO authenticated
USING (public.is_project_member(project_id, auth.uid()));

CREATE TRIGGER trg_moda_slide_jobs_updated_at
BEFORE UPDATE ON public.moda_slide_jobs
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
