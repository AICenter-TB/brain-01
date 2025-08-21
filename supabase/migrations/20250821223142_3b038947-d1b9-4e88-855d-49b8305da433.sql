-- Create a pre-confirmed test user
INSERT INTO auth.users (
  instance_id,
  id,
  aud,
  role,
  email,
  encrypted_password,
  email_confirmed_at,
  recovery_sent_at,
  last_sign_in_at,
  raw_app_meta_data,
  raw_user_meta_data,
  created_at,
  updated_at,
  confirmation_token,
  email_change,
  email_change_token_new,
  recovery_token
) VALUES (
  '00000000-0000-0000-0000-000000000000',
  'fb474fc1-105b-418f-9d64-3a547f98798c',
  'authenticated',
  'authenticated',
  'teste@projectai.com',
  crypt('123456', gen_salt('bf')),
  NOW(),
  NOW(),
  NOW(),
  '{"provider":"email","providers":["email"]}',
  '{"display_name":"Usuário Teste"}',
  NOW(),
  NOW(),
  '',
  '',
  '',
  ''
);

-- Create corresponding profile
INSERT INTO public.profiles (id, display_name, email, created_at, updated_at)
VALUES (
  'fb474fc1-105b-418f-9d64-3a547f98798c',
  'Usuário Teste',
  'teste@projectai.com',
  NOW(),
  NOW()
);