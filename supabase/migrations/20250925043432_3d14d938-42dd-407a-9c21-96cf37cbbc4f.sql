-- Create a function to auto-generate project actions for new projects
CREATE OR REPLACE FUNCTION public.create_default_project_actions(project_id_param uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  -- Insert default actions for common agents
  INSERT INTO public.project_actions (
    project_id,
    agent_id,
    title,
    description,
    priority,
    status,
    required_info,
    estimated_duration,
    external_research_type
  )
  SELECT 
    project_id_param,
    agents.id,
    agents.name || ' Analysis',
    'Perform ' || agents.name || ' analysis for the project',
    'medium',
    'pending',
    ARRAY['Project scope', 'Objectives'],
    '25-40 min',
    'External Research'
  FROM agents
  WHERE agents.status = 'available'
  ON CONFLICT DO NOTHING;
END;
$$;

-- Create a trigger to auto-generate actions when a project is created
CREATE OR REPLACE FUNCTION public.trigger_create_project_actions()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  -- Only create actions for active projects
  IF NEW.status = 'active' AND (OLD IS NULL OR OLD.status != 'active') THEN
    PERFORM public.create_default_project_actions(NEW.id);
  END IF;
  
  RETURN NEW;
END;
$$;

-- Create the trigger
DROP TRIGGER IF EXISTS trigger_project_actions_on_status_change ON projects;
CREATE TRIGGER trigger_project_actions_on_status_change
  AFTER INSERT OR UPDATE OF status ON projects
  FOR EACH ROW
  EXECUTE FUNCTION trigger_create_project_actions();