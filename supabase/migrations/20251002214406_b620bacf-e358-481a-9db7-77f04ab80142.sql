-- Insert default project types
INSERT INTO project_types (name, description, is_default, user_id) VALUES
('Lançamento de Produto', 'Projeto focado no lançamento de novos produtos no mercado', true, NULL),
('Campanha de Marketing', 'Campanha publicitária integrada em múltiplos canais', true, NULL),
('Branding', 'Desenvolvimento ou reposicionamento de marca', true, NULL),
('Marketing Digital', 'Estratégias e ações focadas em canais digitais', true, NULL),
('Evento', 'Planejamento e execução de eventos corporativos ou promocionais', true, NULL),
('Rebranding', 'Renovação completa da identidade visual e posicionamento', true, NULL),
('Comunicação Interna', 'Projetos de comunicação voltados para o público interno', true, NULL)
ON CONFLICT DO NOTHING;

-- Insert default sectors
INSERT INTO sectors (name, description, is_default, user_id) VALUES
('Tecnologia', 'Empresas de software, hardware, TI e inovação digital', true, NULL),
('Saúde', 'Hospitais, clínicas, farmacêuticas e serviços médicos', true, NULL),
('Educação', 'Instituições de ensino, cursos e edtech', true, NULL),
('Financeiro', 'Bancos, fintechs, seguros e serviços financeiros', true, NULL),
('Varejo', 'Comércio físico e e-commerce', true, NULL),
('Alimentação', 'Restaurantes, food service e indústria alimentícia', true, NULL),
('Moda', 'Vestuário, acessórios e lifestyle', true, NULL),
('Automotivo', 'Montadoras, concessionárias e serviços automotivos', true, NULL),
('Imobiliário', 'Construtoras, incorporadoras e imobiliárias', true, NULL),
('Entretenimento', 'Mídia, cultura, jogos e lazer', true, NULL),
('Serviços B2B', 'Serviços corporativos e consultorias', true, NULL),
('Indústria', 'Manufatura e produção industrial', true, NULL)
ON CONFLICT DO NOTHING;

-- Insert default clients
INSERT INTO clients (name, is_default, user_id) VALUES
('Cliente Exemplo 1', true, NULL),
('Cliente Exemplo 2', true, NULL),
('Cliente Exemplo 3', true, NULL)
ON CONFLICT DO NOTHING;