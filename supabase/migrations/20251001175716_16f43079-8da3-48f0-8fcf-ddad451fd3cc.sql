-- Remover política antiga que está muito restritiva
DROP POLICY IF EXISTS "AI Center users can manage stages" ON public.stages;

-- Criar nova política que permite ai_center, admins (user_type) e admins (role)
CREATE POLICY "AI Center and Admins can manage stages" 
ON public.stages
FOR ALL 
USING (
  EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE profiles.id = auth.uid() 
    AND (
      profiles.user_type = 'ai_center'::user_type 
      OR profiles.user_type = 'admin'::user_type
    )
  ) 
  OR has_role(auth.uid(), 'admin'::app_role)
);