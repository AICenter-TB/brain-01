-- Remove all existing policies
DROP POLICY IF EXISTS "Users can insert their own project role as owner" ON public.project_roles;
DROP POLICY IF EXISTS "Admins and project managers can manage project roles" ON public.project_roles;
DROP POLICY IF EXISTS "Users can view project roles they have access to" ON public.project_roles;

-- Create simple policies without recursion
CREATE POLICY "Allow insert for authenticated users" 
ON public.project_roles
FOR INSERT 
TO authenticated
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Allow select for authenticated users"
ON public.project_roles
FOR SELECT
TO authenticated
USING (auth.uid() = user_id OR has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Allow update for owners and admins"
ON public.project_roles
FOR UPDATE
TO authenticated
USING (auth.uid() = user_id OR has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Allow delete for owners and admins"
ON public.project_roles
FOR DELETE
TO authenticated
USING (auth.uid() = user_id OR has_role(auth.uid(), 'admin'::app_role));