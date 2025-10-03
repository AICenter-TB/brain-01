-- Atualizar o cassiano1@gmail.com para admin
UPDATE public.user_roles
SET role = 'admin', updated_at = NOW()
WHERE user_id = 'c8e18a22-ae59-4153-96b8-a8caf8916f29';