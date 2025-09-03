-- Create project role enum
CREATE TYPE project_role_enum AS ENUM ('owner', 'manager', 'member', 'viewer', 'guest');

-- Create permissions table for granular permissions
CREATE TABLE public.permissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE,
  description TEXT,
  category TEXT NOT NULL CHECK (category IN ('system', 'project', 'user')),
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Create project roles table (project-level permissions)
CREATE TABLE public.project_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  role project_role_enum NOT NULL,
  custom_permissions JSONB DEFAULT '[]'::jsonb,
  assigned_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(user_id, project_id)
);

-- Create user invitations table for pre-configured role assignments
CREATE TABLE public.user_invitations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL,
  display_name TEXT,
  invited_by UUID NOT NULL REFERENCES auth.users(id),
  system_role app_role DEFAULT 'user'::app_role,
  project_assignments JSONB DEFAULT '[]'::jsonb, -- [{project_id, role, custom_permissions}]
  token TEXT UNIQUE NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  accepted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT now(),
  status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'expired', 'cancelled'))
);

-- Enable RLS on new tables
ALTER TABLE public.permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_invitations ENABLE ROW LEVEL SECURITY;

-- RLS Policies for permissions table
CREATE POLICY "Anyone can view permissions" ON public.permissions
FOR SELECT USING (true);

-- RLS Policies for project_roles table
CREATE POLICY "Users can view project roles they're part of" ON public.project_roles
FOR SELECT USING (
  user_id = auth.uid() OR 
  EXISTS (
    SELECT 1 FROM public.project_roles pr 
    WHERE pr.project_id = project_roles.project_id 
    AND pr.user_id = auth.uid() 
    AND pr.role IN ('owner', 'manager')
  )
);

CREATE POLICY "Project owners and managers can manage project roles" ON public.project_roles
FOR ALL USING (
  EXISTS (
    SELECT 1 FROM public.project_roles pr 
    WHERE pr.project_id = project_roles.project_id 
    AND pr.user_id = auth.uid() 
    AND pr.role IN ('owner', 'manager')
  )
);

CREATE POLICY "Admins can manage all project roles" ON public.project_roles
FOR ALL USING (has_role(auth.uid(), 'admin'::app_role));

-- RLS Policies for user_invitations table
CREATE POLICY "Admins can manage all invitations" ON public.user_invitations
FOR ALL USING (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Users can view invitations sent to them" ON public.user_invitations
FOR SELECT USING (
  email = (SELECT email FROM public.profiles WHERE id = auth.uid())
);

-- Insert default permissions
INSERT INTO public.permissions (name, description, category) VALUES
-- System permissions
('manage_users', 'Manage system users and roles', 'system'),
('view_analytics', 'View system analytics and reports', 'system'),
('manage_settings', 'Manage system settings', 'system'),

-- Project permissions
('view_project', 'View project details', 'project'),
('edit_project', 'Edit project information', 'project'),
('delete_project', 'Delete project', 'project'),
('manage_team', 'Manage project team members', 'project'),
('invite_members', 'Invite new team members', 'project'),
('manage_stages', 'Manage project stages', 'project'),
('view_stages', 'View project stages', 'project'),
('comment_project', 'Comment on project', 'project'),
('approve_changes', 'Approve project changes', 'project'),

-- User permissions
('view_profile', 'View user profiles', 'user'),
('edit_own_profile', 'Edit own profile', 'user');

-- Create trigger for updating updated_at on project_roles
CREATE TRIGGER update_project_roles_updated_at
  BEFORE UPDATE ON public.project_roles
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

-- Create function to get user project role
CREATE OR REPLACE FUNCTION public.get_user_project_role(user_id UUID, project_id UUID)
RETURNS project_role_enum
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role 
  FROM public.project_roles 
  WHERE project_roles.user_id = $1 AND project_roles.project_id = $2
  LIMIT 1;
$$;

-- Create function to check project permission
CREATE OR REPLACE FUNCTION public.has_project_permission(user_id UUID, project_id UUID, permission_name TEXT)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 
    FROM public.project_roles pr
    WHERE pr.user_id = $1 
    AND pr.project_id = $2
    AND (
      -- Check role-based permissions
      (pr.role = 'owner') OR
      (pr.role = 'manager' AND $3 IN ('view_project', 'edit_project', 'manage_team', 'invite_members', 'manage_stages', 'view_stages', 'comment_project')) OR
      (pr.role = 'member' AND $3 IN ('view_project', 'edit_project', 'view_stages', 'comment_project')) OR
      (pr.role = 'viewer' AND $3 IN ('view_project', 'view_stages')) OR
      (pr.role = 'guest' AND $3 IN ('view_project')) OR
      -- Check custom permissions
      (pr.custom_permissions ? $3)
    )
  ) OR
  -- Admins have all permissions
  has_role($1, 'admin'::app_role);
$$;