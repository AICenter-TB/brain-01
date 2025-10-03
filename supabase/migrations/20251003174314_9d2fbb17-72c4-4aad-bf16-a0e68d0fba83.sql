-- Reabilitar RLS na tabela user_roles com políticas corretas
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

-- Política para visualizar: usuários podem ver sua própria role
CREATE POLICY "Users can view their own role"
ON public.user_roles
FOR SELECT
TO authenticated
USING (auth.uid() = user_id);

-- Política para admins visualizarem todas as roles
CREATE POLICY "Admins can view all roles"
ON public.user_roles
FOR SELECT
TO authenticated
USING (has_role(auth.uid(), 'admin'));

-- Política para inserir: apenas admins ou o próprio usuário (para criação inicial)
CREATE POLICY "Users can insert their own role"
ON public.user_roles
FOR INSERT
TO authenticated
WITH CHECK (auth.uid() = user_id OR has_role(auth.uid(), 'admin'));

-- Política para atualizar: apenas admins
CREATE POLICY "Admins can update all roles"
ON public.user_roles
FOR UPDATE
TO authenticated
USING (has_role(auth.uid(), 'admin'));

-- Política para deletar: apenas admins
CREATE POLICY "Admins can delete all roles"
ON public.user_roles
FOR DELETE
TO authenticated
USING (has_role(auth.uid(), 'admin'));