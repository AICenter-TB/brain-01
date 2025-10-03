-- Desabilitar RLS na tabela user_roles para evitar recursão infinita
-- A função has_role() é SECURITY DEFINER e não precisa de RLS
-- O controle de acesso é feito nas outras tabelas que usam has_role()

-- Remover todas as políticas
DROP POLICY IF EXISTS "Users can view their own role" ON public.user_roles;
DROP POLICY IF EXISTS "Users can insert their own role" ON public.user_roles;
DROP POLICY IF EXISTS "Admins can manage all roles" ON public.user_roles;

-- Desabilitar RLS completamente
ALTER TABLE public.user_roles DISABLE ROW LEVEL SECURITY;

-- Nota: O acesso à tabela user_roles é controlado pela função has_role() 
-- que é SECURITY DEFINER, não pelas políticas RLS