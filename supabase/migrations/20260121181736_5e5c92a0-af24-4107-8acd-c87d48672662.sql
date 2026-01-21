-- Insert more clients for selection
INSERT INTO public.clients (name) VALUES 
  ('Empresa Alpha'),
  ('Tech Solutions'),
  ('Innovation Labs'),
  ('Digital Partners'),
  ('Global Industries')
ON CONFLICT DO NOTHING;