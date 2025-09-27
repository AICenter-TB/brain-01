-- Insert 4 stage categories
INSERT INTO public.stage_categories (name, description, color, icon) VALUES 
('Research & Analysis', 'Market research, analysis and data gathering stages', '#3B82F6', 'search'),
('Strategic Planning', 'Strategic planning and mapping activities', '#10B981', 'target'),
('Innovation & Development', 'Innovation, ideation and development phases', '#F59E0B', 'lightbulb'),
('Evaluation & Benchmarking', 'Assessment, evaluation and benchmarking activities', '#8B5CF6', 'bar-chart-3');

-- Get the category IDs for reference
-- Research & Analysis stages
INSERT INTO public.stages (name, description, category_id, order_index, estimated_duration, required_agents, deliverables, status) 
SELECT 
  'Interview Co-Creator', 
  'Collaborative interview process with stakeholders', 
  sc.id, 
  1, 
  '2-3 hours', 
  ARRAY['Interview Specialist', 'Content Analyst'], 
  ARRAY['Interview transcripts', 'Key insights summary'],
  'active'
FROM stage_categories sc WHERE sc.name = 'Research & Analysis';

INSERT INTO public.stages (name, description, category_id, order_index, estimated_duration, required_agents, deliverables, status) 
SELECT 
  'Interview Analysis', 
  'Deep analysis of interview data and insights extraction', 
  sc.id, 
  2, 
  '4-6 hours', 
  ARRAY['Data Analyst', 'Content Analyst'], 
  ARRAY['Analysis report', 'Key findings'],
  'active'
FROM stage_categories sc WHERE sc.name = 'Research & Analysis';

INSERT INTO public.stages (name, description, category_id, order_index, estimated_duration, required_agents, deliverables, status) 
SELECT 
  'Market Research', 
  'Comprehensive market analysis and competitive landscape', 
  sc.id, 
  3, 
  '1-2 days', 
  ARRAY['Market Researcher', 'Competitive Analyst'], 
  ARRAY['Market analysis report', 'Competitive matrix'],
  'active'
FROM stage_categories sc WHERE sc.name = 'Research & Analysis';

INSERT INTO public.stages (name, description, category_id, order_index, estimated_duration, required_agents, deliverables, status) 
SELECT 
  'Trends Analysis', 
  'Industry trends identification and impact assessment', 
  sc.id, 
  4, 
  '3-4 hours', 
  ARRAY['Trend Analyst', 'Market Researcher'], 
  ARRAY['Trends report', 'Impact analysis'],
  'active'
FROM stage_categories sc WHERE sc.name = 'Research & Analysis';

-- Strategic Planning stages
INSERT INTO public.stages (name, description, category_id, order_index, estimated_duration, required_agents, deliverables, status) 
SELECT 
  'Capabilities Mapping', 
  'Mapping organizational capabilities and competencies', 
  sc.id, 
  1, 
  '4-6 hours', 
  ARRAY['Strategy Consultant', 'Business Analyst'], 
  ARRAY['Capability matrix', 'Skills assessment'],
  'active'
FROM stage_categories sc WHERE sc.name = 'Strategic Planning';

INSERT INTO public.stages (name, description, category_id, order_index, estimated_duration, required_agents, deliverables, status) 
SELECT 
  'Internal Strategic Challenges Mapping', 
  'Identification and analysis of internal strategic challenges', 
  sc.id, 
  2, 
  '6-8 hours', 
  ARRAY['Strategy Consultant', 'Risk Analyst'], 
  ARRAY['Challenge matrix', 'Risk assessment'],
  'active'
FROM stage_categories sc WHERE sc.name = 'Strategic Planning';

INSERT INTO public.stages (name, description, category_id, order_index, estimated_duration, required_agents, deliverables, status) 
SELECT 
  'Ecosystem Mapping', 
  'Mapping business ecosystem and stakeholder relationships', 
  sc.id, 
  3, 
  '4-5 hours', 
  ARRAY['Business Analyst', 'Strategy Consultant'], 
  ARRAY['Ecosystem map', 'Stakeholder analysis'],
  'active'
FROM stage_categories sc WHERE sc.name = 'Strategic Planning';

-- Innovation & Development stages
INSERT INTO public.stages (name, description, category_id, order_index, estimated_duration, required_agents, deliverables, status) 
SELECT 
  'Innovation Readiness', 
  'Assessment of innovation capabilities and readiness', 
  sc.id, 
  1, 
  '3-4 hours', 
  ARRAY['Innovation Consultant', 'Business Analyst'], 
  ARRAY['Readiness assessment', 'Innovation roadmap'],
  'active'
FROM stage_categories sc WHERE sc.name = 'Innovation & Development';

INSERT INTO public.stages (name, description, category_id, order_index, estimated_duration, required_agents, deliverables, status) 
SELECT 
  'Ideation Session', 
  'Collaborative ideation and brainstorming sessions', 
  sc.id, 
  2, 
  '2-3 hours', 
  ARRAY['Innovation Facilitator', 'Creative Director'], 
  ARRAY['Idea portfolio', 'Concept proposals'],
  'active'
FROM stage_categories sc WHERE sc.name = 'Innovation & Development';

-- Evaluation & Benchmarking stages
INSERT INTO public.stages (name, description, category_id, order_index, estimated_duration, required_agents, deliverables, status) 
SELECT 
  'Internal Diagnosis Overview', 
  'Comprehensive internal diagnosis and health check', 
  sc.id, 
  1, 
  '1-2 days', 
  ARRAY['Business Analyst', 'Operations Consultant'], 
  ARRAY['Diagnosis report', 'Improvement recommendations'],
  'active'
FROM stage_categories sc WHERE sc.name = 'Evaluation & Benchmarking';

INSERT INTO public.stages (name, description, category_id, order_index, estimated_duration, required_agents, deliverables, status) 
SELECT 
  'Benchmark Analysis', 
  'Industry benchmarking and performance comparison', 
  sc.id, 
  2, 
  '6-8 hours', 
  ARRAY['Benchmark Analyst', 'Data Analyst'], 
  ARRAY['Benchmark report', 'Performance gaps analysis'],
  'active'
FROM stage_categories sc WHERE sc.name = 'Evaluation & Benchmarking';