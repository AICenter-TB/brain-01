-- Drop existing policies for project_types first
DROP POLICY IF EXISTS "Users can create their own project types" ON project_types;
DROP POLICY IF EXISTS "Users can update their own project types" ON project_types;
DROP POLICY IF EXISTS "Users can delete their own project types" ON project_types;
DROP POLICY IF EXISTS "Users can view their own project types and default ones" ON project_types;
DROP POLICY IF EXISTS "Admins can manage all project types" ON project_types;

-- Drop existing policies for sectors
DROP POLICY IF EXISTS "Users can create their own sectors" ON sectors;
DROP POLICY IF EXISTS "Users can update their own sectors" ON sectors;
DROP POLICY IF EXISTS "Users can delete their own sectors" ON sectors;
DROP POLICY IF EXISTS "Users can view their own sectors and default ones" ON sectors;
DROP POLICY IF EXISTS "Admins can manage all sectors" ON sectors;

-- Drop existing policies for clients
DROP POLICY IF EXISTS "Users can create their own clients" ON clients;
DROP POLICY IF EXISTS "Users can update their own clients" ON clients;
DROP POLICY IF EXISTS "Users can delete their own clients" ON clients;
DROP POLICY IF EXISTS "Users can view their own clients and default clients" ON clients;

-- Now remove user_id columns
ALTER TABLE project_types DROP COLUMN IF EXISTS user_id;
ALTER TABLE sectors DROP COLUMN IF EXISTS user_id;
ALTER TABLE clients DROP COLUMN IF EXISTS user_id;

-- Create new simplified policies for project_types
CREATE POLICY "Everyone can view project types" ON project_types
FOR SELECT USING (true);

CREATE POLICY "Admins can manage project types" ON project_types
FOR ALL USING (has_role(auth.uid(), 'admin'::app_role));

-- Create new simplified policies for sectors
CREATE POLICY "Everyone can view sectors" ON sectors
FOR SELECT USING (true);

CREATE POLICY "Admins can manage sectors" ON sectors
FOR ALL USING (has_role(auth.uid(), 'admin'::app_role));

-- Create new simplified policies for clients
CREATE POLICY "Everyone can view clients" ON clients
FOR SELECT USING (true);

CREATE POLICY "Admins can manage clients" ON clients
FOR ALL USING (has_role(auth.uid(), 'admin'::app_role));