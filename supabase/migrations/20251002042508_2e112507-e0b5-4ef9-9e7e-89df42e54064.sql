-- Drop existing foreign key if it exists and points to wrong table
ALTER TABLE project_actions 
DROP CONSTRAINT IF EXISTS project_actions_stage_id_fkey;

-- Add correct foreign key constraint pointing to project_stages
ALTER TABLE project_actions
ADD CONSTRAINT project_actions_stage_id_fkey 
FOREIGN KEY (stage_id) 
REFERENCES project_stages(id) 
ON DELETE SET NULL;

-- Now update existing project_actions to link them to their corresponding project stages
UPDATE project_actions pa
SET stage_id = ps.id
FROM project_stages ps
INNER JOIN stages s ON s.name = ps.nome
WHERE pa.project_id = ps.project_id
  AND pa.agent_id = s.agent_id
  AND pa.stage_id IS NULL;