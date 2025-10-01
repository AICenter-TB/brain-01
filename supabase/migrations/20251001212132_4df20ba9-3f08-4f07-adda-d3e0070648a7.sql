-- Create marketing_plans table
CREATE TABLE IF NOT EXISTS public.marketing_plans (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  session_id TEXT NOT NULL,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  type TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft',
  briefing_data JSONB,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.marketing_plans ENABLE ROW LEVEL SECURITY;

-- RLS Policies for marketing_plans
CREATE POLICY "Users can view their own marketing plans"
  ON public.marketing_plans
  FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own marketing plans"
  ON public.marketing_plans
  FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own marketing plans"
  ON public.marketing_plans
  FOR UPDATE
  USING (auth.uid() = user_id);

CREATE POLICY "Users can delete their own marketing plans"
  ON public.marketing_plans
  FOR DELETE
  USING (auth.uid() = user_id);

-- Create user_invitations table
CREATE TABLE IF NOT EXISTS public.user_invitations (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  email TEXT NOT NULL,
  display_name TEXT,
  system_role app_role NOT NULL DEFAULT 'user',
  user_type user_type NOT NULL DEFAULT 'agent_user',
  status TEXT NOT NULL DEFAULT 'pending',
  invitation_token TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
  invited_by UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  project_assignments JSONB DEFAULT '[]'::jsonb,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.user_invitations ENABLE ROW LEVEL SECURITY;

-- RLS Policies for user_invitations
CREATE POLICY "Admins can manage all invitations"
  ON public.user_invitations
  FOR ALL
  USING (has_role(auth.uid(), 'admin'));

CREATE POLICY "Users can view invitations they created"
  ON public.user_invitations
  FOR SELECT
  USING (auth.uid() = invited_by);

-- Create indexes
CREATE INDEX idx_marketing_plans_user_id ON public.marketing_plans(user_id);
CREATE INDEX idx_marketing_plans_created_at ON public.marketing_plans(created_at DESC);
CREATE INDEX idx_user_invitations_email ON public.user_invitations(email);
CREATE INDEX idx_user_invitations_token ON public.user_invitations(invitation_token);
CREATE INDEX idx_user_invitations_status ON public.user_invitations(status);

-- Trigger for updated_at on marketing_plans
CREATE TRIGGER update_marketing_plans_updated_at
  BEFORE UPDATE ON public.marketing_plans
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

-- Trigger for updated_at on user_invitations
CREATE TRIGGER update_user_invitations_updated_at
  BEFORE UPDATE ON public.user_invitations
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();