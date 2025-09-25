-- Corrigir status dos agentes que ficaram presos em "running"
UPDATE project_actions 
SET status = 'pending' 
WHERE project_id = '8343d11f-3dde-4853-953c-faf9cb3e9be5' 
AND status = 'running';