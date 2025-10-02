-- Create table for stage completion requests
CREATE TABLE IF NOT EXISTS public.stage_completion_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  stage_id UUID NOT NULL REFERENCES public.project_stages(id) ON DELETE CASCADE,
  agent_id UUID NOT NULL REFERENCES public.agents(id) ON DELETE CASCADE,
  document_id UUID NOT NULL REFERENCES public.agent_documents(id) ON DELETE CASCADE,
  requested_by UUID NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  approved_by UUID,
  approved_at TIMESTAMP WITH TIME ZONE,
  rejection_reason TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.stage_completion_requests ENABLE ROW LEVEL SECURITY;

-- Policy: Users can view requests for their projects
CREATE POLICY "Users can view requests for their projects"
ON public.stage_completion_requests
FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM public.projects
    WHERE projects.id = stage_completion_requests.project_id
    AND projects.user_id = auth.uid()
  )
);

-- Policy: Users can create requests for their projects
CREATE POLICY "Users can create requests for their projects"
ON public.stage_completion_requests
FOR INSERT
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.projects
    WHERE projects.id = stage_completion_requests.project_id
    AND projects.user_id = auth.uid()
  )
);

-- Policy: Admins can view all requests
CREATE POLICY "Admins can view all requests"
ON public.stage_completion_requests
FOR SELECT
USING (has_role(auth.uid(), 'admin'::app_role));

-- Policy: Admins can update all requests
CREATE POLICY "Admins can update all requests"
ON public.stage_completion_requests
FOR UPDATE
USING (has_role(auth.uid(), 'admin'::app_role));

-- Create trigger for updated_at
CREATE TRIGGER update_stage_completion_requests_updated_at
BEFORE UPDATE ON public.stage_completion_requests
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- Add index for better performance
CREATE INDEX idx_stage_completion_requests_status ON public.stage_completion_requests(status);
CREATE INDEX idx_stage_completion_requests_project_id ON public.stage_completion_requests(project_id);
CREATE INDEX idx_stage_completion_requests_stage_id ON public.stage_completion_requests(stage_id);