-- Inserir as ações faltantes para o projeto baseadas na imagem de referência
INSERT INTO project_actions (
  project_id, 
  agent_id, 
  title, 
  description, 
  priority, 
  status, 
  required_info, 
  estimated_duration, 
  external_research_type
) VALUES
-- Análise de Concorrentes
(
  '8343d11f-3dde-4853-953c-faf9cb3e9be5',
  '9cdce16e-c712-4718-a148-cfcecdeb7574',
  'Análise de Concorrentes',
  'Realizar uma pesquisa externa e análise detalhada dos concorrentes diretos e indiretos no mercado',
  'alta',
  'pending',
  ARRAY['Informações do mercado', 'Objetivos do projeto'],
  '30-45 min',
  'Pesquisa Externa'
),
-- Pesquisa de Tendências
(
  '8343d11f-3dde-4853-953c-faf9cb3e9be5',
  '9cdce16e-c712-4718-a148-cfcecdeb7574',
  'Pesquisa de Tendências',
  'Realizar pesquisa externa das principais tendências do setor e mercado',
  'media',
  'pending',
  ARRAY['Segmento de mercado', 'Objetivos do projeto'],
  '20-30 min',
  'Pesquisa Externa'
),
-- Análise de Concorrentes (segunda instância)
(
  '8343d11f-3dde-4853-953c-faf9cb3e9be5',
  '278f14eb-31de-4b1c-b45a-df76121f3bb2',
  'Análise de Concorrentes',
  'Análise aprofundada dos processos e estratégias dos concorrentes principais',
  'alta',
  'pending',
  ARRAY['Lista de concorrentes', 'Estratégias de mercado'],
  '35-50 min',
  'Pesquisa Externa'
),
-- Pesquisa de Tendências (segunda instância)
(
  '8343d11f-3dde-4853-953c-faf9cb3e9be5',
  '278f14eb-31de-4b1c-b45a-df76121f3bb2',
  'Pesquisa de Tendências',
  'Identificar tendências emergentes no setor e oportunidades de negócio',
  'media',
  'pending',
  ARRAY['Setor de atuação', 'Público-alvo'],
  '25-35 min',
  'Pesquisa Externa'
)
ON CONFLICT (id) DO NOTHING;