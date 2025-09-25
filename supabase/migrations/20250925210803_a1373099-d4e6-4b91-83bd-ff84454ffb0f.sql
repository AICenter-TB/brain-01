-- Create user type enum
CREATE TYPE public.user_type AS ENUM (
  'admin',           -- System administrators - redirect to admin panel
  'project_manager', -- Project managers - redirect to projects dashboard  
  'client',          -- Clients - redirect to client dashboard
  'agent_user',      -- Regular users - redirect to main dashboard
  'viewer'           -- Read-only users - redirect to viewer dashboard
);

-- Add user_type column to profiles table
ALTER TABLE public.profiles 
ADD COLUMN user_type public.user_type DEFAULT 'agent_user';

-- Update existing profiles to have default user_type based on current user_roles
UPDATE public.profiles 
SET user_type = CASE 
  WHEN EXISTS (
    SELECT 1 FROM public.user_roles ur 
    WHERE ur.user_id = profiles.id AND ur.role = 'admin'
  ) THEN 'admin'::public.user_type
  ELSE 'agent_user'::public.user_type
END;

-- Create function to get user profile with type
CREATE OR REPLACE FUNCTION public.get_user_profile_with_type(user_id_param uuid)
RETURNS TABLE (
  id uuid,
  display_name text,
  email text,
  user_type public.user_type,
  system_role public.app_role
) 
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT 
    p.id,
    p.display_name,
    p.email,
    p.user_type,
    COALESCE(ur.role, 'user'::public.app_role) as system_role
  FROM public.profiles p
  LEFT JOIN public.user_roles ur ON p.id = ur.user_id
  WHERE p.id = user_id_param;
$$;

-- Update handle_new_user function to set default user_type
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Insert into profiles table with default user_type
  INSERT INTO public.profiles (id, display_name, email, user_type)
  VALUES (
    NEW.id, 
    NEW.raw_user_meta_data->>'display_name', 
    NEW.email,
    'agent_user'::public.user_type
  );
  
  -- Assign default user role
  INSERT INTO public.user_roles (user_id, role)
  VALUES (NEW.id, 'user');
  
  RETURN NEW;
END;
$$;