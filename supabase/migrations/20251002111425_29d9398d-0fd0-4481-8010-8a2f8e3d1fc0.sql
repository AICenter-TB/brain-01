-- Fix stage_id in project_actions by linking to project_stages
-- This associates actions with their corresponding project stages based on agent assignment

UPDATE project_actions pa
SET stage_id = (
  SELECT ps.id
  FROM project_stages ps
  INNER JOIN stages s ON s.name = ps.nome
  WHERE ps.project_id = pa.project_id
    AND s.agent_id = pa.agent_id
  LIMIT 1
)
WHERE pa.stage_id IS NULL
  AND EXISTS (
    SELECT 1
    FROM project_stages ps
    INNER JOIN stages s ON s.name = ps.nome
    WHERE ps.project_id = pa.project_id
      AND s.agent_id = pa.agent_id
  );