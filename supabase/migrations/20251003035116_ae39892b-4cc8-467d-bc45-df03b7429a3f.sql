-- Atualizar stages sem agent_id para vincular aos agentes corretos

-- Market Research -> Market Research Specialist
UPDATE stages 
SET agent_id = '155363bf-8534-43cd-93e4-4cd583cf5375'
WHERE name = 'Market Research' AND agent_id IS NULL;

-- Trends Analysis -> Trends Analyst
UPDATE stages 
SET agent_id = '4c2939be-9aee-4ce5-bdcf-f1e561904b86'
WHERE name = 'Trends Analysis' AND agent_id IS NULL;

-- Ecosystem Mapping -> Ecosystem Mapper
UPDATE stages 
SET agent_id = '82bb99b4-e5b2-4057-82a4-f7b691006877'
WHERE name = 'Ecosystem Mapping' AND agent_id IS NULL;

-- Benchmark Analysis -> Benchmark Analyst
UPDATE stages 
SET agent_id = 'ce2ba95e-df0f-4581-b78d-a497d04b1407'
WHERE name = 'Benchmark Analysis' AND agent_id IS NULL;

-- Interview Co-Creator -> Interview Co-Creator
UPDATE stages 
SET agent_id = 'bfb06f14-75f1-4789-80d3-b0fee5b26592'
WHERE name = 'Interview Co-Creator' AND agent_id IS NULL;