-- Drop the existing restrictive policy for viewing clients
DROP POLICY IF EXISTS "Authenticated users can view clients" ON public.clients;

-- Create a new public policy that allows everyone to view clients
-- This is consistent with sectors and project_types which are also public config data
CREATE POLICY "Everyone can view clients" 
ON public.clients 
FOR SELECT 
USING (true);