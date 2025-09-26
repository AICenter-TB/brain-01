-- Fix RLS policy for user_invitations to allow admins to create invitations
DROP POLICY IF EXISTS "Admins can manage all invitations" ON public.user_invitations;

CREATE POLICY "Admins can create invitations" 
ON public.user_invitations 
FOR INSERT 
TO authenticated
WITH CHECK (
  has_role(auth.uid(), 'admin'::app_role) AND 
  invited_by = auth.uid()
);

CREATE POLICY "Admins can view all invitations" 
ON public.user_invitations 
FOR SELECT 
TO authenticated
USING (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Admins can update invitations" 
ON public.user_invitations 
FOR UPDATE 
TO authenticated
USING (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Admins can delete invitations" 
ON public.user_invitations 
FOR DELETE 
TO authenticated
USING (has_role(auth.uid(), 'admin'::app_role));