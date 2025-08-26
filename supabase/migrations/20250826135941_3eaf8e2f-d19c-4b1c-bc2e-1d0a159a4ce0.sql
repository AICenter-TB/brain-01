-- Add the test user as admin
-- First, let's check if the user exists and add admin role
INSERT INTO public.user_roles (user_id, role)
SELECT id, 'admin'::app_role 
FROM auth.users 
WHERE email = 'teste@projectai.com'
ON CONFLICT (user_id, role) DO NOTHING;