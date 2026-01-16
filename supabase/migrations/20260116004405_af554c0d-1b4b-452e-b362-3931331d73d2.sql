-- Add unique constraint on user_id for upsert to work
ALTER TABLE public.user_roles ADD CONSTRAINT user_roles_user_id_unique UNIQUE (user_id);

-- Create admin user profile and role (run this after creating user in Auth dashboard)
-- First, let's check if there's already a user with this email and set them as admin
DO $$
DECLARE
  admin_user_id uuid;
BEGIN
  -- Get user ID from auth.users by email
  SELECT id INTO admin_user_id FROM auth.users WHERE email = 'admin@brain.com.br';
  
  IF admin_user_id IS NOT NULL THEN
    -- Ensure profile exists and is set as admin
    UPDATE public.profiles 
    SET user_role = 'admin', display_name = COALESCE(display_name, 'Admin Brain')
    WHERE id = admin_user_id;
    
    -- Ensure user_roles entry exists
    INSERT INTO public.user_roles (user_id, role)
    VALUES (admin_user_id, 'admin')
    ON CONFLICT (user_id) DO UPDATE SET role = 'admin';
  END IF;
END $$;