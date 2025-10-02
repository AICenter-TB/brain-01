-- Update project_actions to link to project_stages that exist in the project
-- This matches actions to project stages based on the master stage's agent_id

UPDATE project_actions
SET stage_id = subquery.project_stage_id
FROM (
  SELECT 
    pa.id as action_id,
    ps.id as project_stage_id
  FROM project_actions pa
  INNER JOIN project_stages ps ON pa.project_id = ps.project_id
  INNER JOIN stages s ON s.name = ps.nome AND s.agent_id = pa.agent_id
  WHERE pa.stage_id IS NULL
    AND s.agent_id IS NOT NULL
) as subquery
WHERE project_actions.id = subquery.action_id;