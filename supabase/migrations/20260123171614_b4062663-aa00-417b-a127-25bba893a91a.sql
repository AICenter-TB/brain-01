-- Insert Marketing AI Agents
INSERT INTO agents (id, name, description, category, status, capabilities, color, icon, prompt, agent_type)
VALUES 
  (
    'a1b2c3d4-e5f6-7890-abcd-ef1234567890',
    'AI Planning Agent',
    'Create comprehensive marketing strategies and campaign plans with AI-powered insights and recommendations. This agent helps you develop detailed marketing plans, analyze market trends, and optimize your campaign strategies.',
    'marketing',
    'active',
    ARRAY['Marketing Strategy', 'Campaign Planning', 'Market Analysis', 'Budget Planning', 'ROI Optimization'],
    '#8B5CF6',
    'target',
    'Você é um agente especialista em planejamento de marketing. Sua função é ajudar a criar estratégias de marketing abrangentes, planos de campanha detalhados, análises de mercado e recomendações baseadas em dados. Sempre forneça insights acionáveis e estruturados.',
    'internal'
  ),
  (
    'b2c3d4e5-f6a7-8901-bcde-f12345678901',
    'AI Content Development Agent',
    'Generate high-quality marketing content, social media posts, blog articles, email campaigns, and creative assets. This agent specializes in creating engaging content tailored to your brand voice and target audience.',
    'marketing',
    'active',
    ARRAY['Content Writing', 'Social Media Posts', 'Blog Articles', 'Email Campaigns', 'Creative Copy'],
    '#EC4899',
    'file-text',
    'Você é um agente especialista em desenvolvimento de conteúdo de marketing. Sua função é criar conteúdo de alta qualidade incluindo posts para redes sociais, artigos de blog, campanhas de email e textos criativos. Sempre adapte o tom e estilo ao público-alvo e à voz da marca.',
    'internal'
  )
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  description = EXCLUDED.description,
  category = EXCLUDED.category,
  status = EXCLUDED.status,
  capabilities = EXCLUDED.capabilities,
  color = EXCLUDED.color,
  icon = EXCLUDED.icon,
  prompt = EXCLUDED.prompt,
  agent_type = EXCLUDED.agent_type,
  updated_at = now();