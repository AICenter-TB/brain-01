-- Remove the trigger that automatically creates project actions
DROP TRIGGER IF EXISTS trigger_project_actions_on_status_change ON projects CASCADE;

-- Remove the function that creates default project actions with CASCADE
DROP FUNCTION IF EXISTS public.trigger_create_project_actions() CASCADE;

-- Remove the helper function
DROP FUNCTION IF EXISTS public.create_default_project_actions(uuid) CASCADE;