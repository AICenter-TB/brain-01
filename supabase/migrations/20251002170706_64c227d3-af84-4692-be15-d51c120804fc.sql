-- Fix RLS policies for agents, stage_categories and stages
-- Allow users with user_type 'ai_center' or 'admin' to manage these tables

-- Drop existing restrictive policies for agents
DROP POLICY IF EXISTS "AI Center users can manage agents" ON agents;
DROP POLICY IF EXISTS "Admins can manage agents" ON agents;

-- Create new comprehensive policy for agents
CREATE POLICY "AI Center and Admin users can manage agents"
ON agents
FOR ALL
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM profiles
    WHERE profiles.id = auth.uid()
    AND profiles.user_type IN ('ai_center', 'admin')
  )
  OR has_role(auth.uid(), 'admin'::app_role)
);

-- Drop existing restrictive policy for stage_categories
DROP POLICY IF EXISTS "AI Center users can manage stage categories" ON stage_categories;

-- Create new comprehensive policy for stage_categories
CREATE POLICY "AI Center and Admin users can manage stage categories"
ON stage_categories
FOR ALL
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM profiles
    WHERE profiles.id = auth.uid()
    AND profiles.user_type IN ('ai_center', 'admin')
  )
  OR has_role(auth.uid(), 'admin'::app_role)
);

-- Drop existing restrictive policy for stages
DROP POLICY IF EXISTS "AI Center and Admins can manage stages" ON stages;

-- Create new comprehensive policy for stages
CREATE POLICY "AI Center and Admin users can manage stages"
ON stages
FOR ALL
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM profiles
    WHERE profiles.id = auth.uid()
    AND profiles.user_type IN ('ai_center', 'admin')
  )
  OR has_role(auth.uid(), 'admin'::app_role)
);