-- Update project_actions to associate them with the correct stages
-- This matches actions to stages based on the agent_id in stages table

UPDATE project_actions pa
SET stage_id = ps.id,
    updated_at = NOW()
FROM project_stages ps,
     stages s
WHERE pa.project_id = ps.project_id
  AND s.id = (
    SELECT id FROM stages 
    WHERE agent_id = pa.agent_id 
    LIMIT 1
  )
  AND ps.nome = s.name
  AND pa.stage_id IS NULL;