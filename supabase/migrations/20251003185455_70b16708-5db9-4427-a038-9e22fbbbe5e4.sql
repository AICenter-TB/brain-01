-- Adicionar role de viewer para cassiano1@gmail.com no projeto AgroFuture Tech
-- Usuário ID: c8e18a22-ae59-4153-96b8-a8caf8916f29
-- Projeto ID: 8fe84897-105a-4cf1-8232-60d02bd7b360

INSERT INTO public.project_roles (user_id, project_id, role)
VALUES (
  'c8e18a22-ae59-4153-96b8-a8caf8916f29',
  '8fe84897-105a-4cf1-8232-60d02bd7b360',
  'viewer'
)
ON CONFLICT (user_id, project_id) 
DO UPDATE SET role = EXCLUDED.role;