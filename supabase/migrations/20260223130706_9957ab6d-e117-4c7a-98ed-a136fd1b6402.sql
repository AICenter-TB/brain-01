
-- =============================================
-- POPULATE PART 1: Methodologies & Categories
-- =============================================

-- 1) NEW METHODOLOGIES
INSERT INTO public.methodologies (id, name, description, color, order_index) VALUES
  ('a1b2c3d4-1111-4000-a000-000000000001', 'CVB', 'Journey framework: Discovery → Concept Definition → Model Business → Test → Structuring', '#10b981', 2),
  ('a1b2c3d4-1111-4000-a000-000000000002', 'Foresight', 'Journey framework: Diagnosis → Future Scenarios → Definition → Design', '#f59e0b', 3),
  ('a1b2c3d4-1111-4000-a000-000000000003', 'Open Innovation', 'Journey framework: Diagnosis → Ecosystem → Matchmarketing → Co-creation', '#8b5cf6', 4)
ON CONFLICT (id) DO NOTHING;

-- 2) ADDITIONAL DELIVERABLES FOR STRATEGY
INSERT INTO public.stage_categories (id, name, description, color, methodology_id, order_index) VALUES
  ('d1000001-0000-4000-a000-000000000001', 'Definition of Territories', 'Business Model Options, Value Capture, Unit Economics, and Validation Plan', '#6366f1', '21516c9e-b53e-49c4-8907-2d3498e87702', 6),
  ('d1000001-0000-4000-a000-000000000002', 'Prioritization of Territories', 'Business Model Options, Value Capture, Unit Economics, and Validation Plan', '#6366f1', '21516c9e-b53e-49c4-8907-2d3498e87702', 7),
  ('d1000001-0000-4000-a000-000000000003', 'Execution', 'Business Model Options, Value Capture, Unit Economics, and Validation Plan', '#6366f1', '21516c9e-b53e-49c4-8907-2d3498e87702', 8)
ON CONFLICT (id) DO NOTHING;

-- 3) CVB DELIVERABLES
INSERT INTO public.stage_categories (id, name, description, color, methodology_id, order_index) VALUES
  ('d2000001-0000-4000-a000-000000000001', 'Discovery', 'Pesquisa exploratória, análise de mercado e identificação de oportunidades de inovação', '#10b981', 'a1b2c3d4-1111-4000-a000-000000000001', 1),
  ('d2000001-0000-4000-a000-000000000002', 'Concept Definition', 'Definição e validação de conceitos de produto/serviço com base em insights coletados', '#10b981', 'a1b2c3d4-1111-4000-a000-000000000001', 2),
  ('d2000001-0000-4000-a000-000000000003', 'Model Business', 'Modelagem de negócios, viabilidade econômica e design de receita', '#10b981', 'a1b2c3d4-1111-4000-a000-000000000001', 3),
  ('d2000001-0000-4000-a000-000000000004', 'Test & Validation', 'Testes de conceito, prototipagem e validação com stakeholders e usuários', '#10b981', 'a1b2c3d4-1111-4000-a000-000000000001', 4),
  ('d2000001-0000-4000-a000-000000000005', 'Structuring', 'Estruturação operacional, go-to-market e roadmap de lançamento', '#10b981', 'a1b2c3d4-1111-4000-a000-000000000001', 5)
ON CONFLICT (id) DO NOTHING;

-- 4) FORESIGHT DELIVERABLES
INSERT INTO public.stage_categories (id, name, description, color, methodology_id, order_index) VALUES
  ('d3000001-0000-4000-a000-000000000001', 'Foresight Diagnosis', 'Análise do estado atual, forças de mudança e sinais fracos do ambiente externo', '#f59e0b', 'a1b2c3d4-1111-4000-a000-000000000002', 1),
  ('d3000001-0000-4000-a000-000000000002', 'Future Scenarios', 'Construção de cenários futuros plausíveis e análise de impacto', '#f59e0b', 'a1b2c3d4-1111-4000-a000-000000000002', 2),
  ('d3000001-0000-4000-a000-000000000003', 'Strategic Definition', 'Definição de direcionamentos estratégicos e posicionamento futuro', '#f59e0b', 'a1b2c3d4-1111-4000-a000-000000000002', 3),
  ('d3000001-0000-4000-a000-000000000004', 'Future Design', 'Design de estratégias, roadmaps e portfólio de inovação', '#f59e0b', 'a1b2c3d4-1111-4000-a000-000000000002', 4)
ON CONFLICT (id) DO NOTHING;

-- 5) OPEN INNOVATION DELIVERABLES
INSERT INTO public.stage_categories (id, name, description, color, methodology_id, order_index) VALUES
  ('d4000001-0000-4000-a000-000000000001', 'Innovation Diagnosis', 'Diagnóstico de necessidades de inovação aberta e gaps internos', '#8b5cf6', 'a1b2c3d4-1111-4000-a000-000000000003', 1),
  ('d4000001-0000-4000-a000-000000000002', 'Ecosystem Mapping', 'Mapeamento do ecossistema de inovação: startups, academia, corporações', '#8b5cf6', 'a1b2c3d4-1111-4000-a000-000000000003', 2),
  ('d4000001-0000-4000-a000-000000000003', 'Matchmarketing', 'Matchmaking estratégico com parceiros potenciais do ecossistema', '#8b5cf6', 'a1b2c3d4-1111-4000-a000-000000000003', 3),
  ('d4000001-0000-4000-a000-000000000004', 'Co-creation', 'Sessões de co-criação, prototipagem colaborativa e validação conjunta', '#8b5cf6', 'a1b2c3d4-1111-4000-a000-000000000003', 4)
ON CONFLICT (id) DO NOTHING;
