
-- Table to store per-user permission group overrides
CREATE TABLE public.user_permission_overrides (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  permission_group text NOT NULL,
  enabled boolean NOT NULL DEFAULT false,
  updated_at timestamptz DEFAULT now(),
  updated_by uuid REFERENCES auth.users(id),
  UNIQUE(user_id, permission_group)
);

ALTER TABLE public.user_permission_overrides ENABLE ROW LEVEL SECURITY;

-- RLS: Admins can do everything
CREATE POLICY "Admins can manage all permission overrides"
  ON public.user_permission_overrides
  FOR ALL
  TO authenticated
  USING (has_role(auth.uid(), 'admin'::app_role))
  WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

-- RLS: Users can read their own overrides
CREATE POLICY "Users can view own permission overrides"
  ON public.user_permission_overrides
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

-- Function to get effective permission groups for a user (role defaults + overrides)
CREATE OR REPLACE FUNCTION public.get_user_permission_overrides(_user_id uuid)
RETURNS TABLE(permission_group text, enabled boolean)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT permission_group, enabled
  FROM public.user_permission_overrides
  WHERE user_id = _user_id;
$$;

-- Trigger to auto-update updated_at
CREATE TRIGGER update_user_permission_overrides_updated_at
  BEFORE UPDATE ON public.user_permission_overrides
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();
