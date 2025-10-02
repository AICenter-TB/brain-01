-- Update current user to admin role
UPDATE user_roles 
SET role = 'admin'::app_role 
WHERE user_id = '6c48af16-2c6a-4f46-b57a-bc2d8e8e217e';