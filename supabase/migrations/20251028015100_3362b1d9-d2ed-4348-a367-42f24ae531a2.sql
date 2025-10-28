-- Drop the existing function
DROP FUNCTION IF EXISTS public.get_user_profile_with_type(uuid);

-- Recreate the function with cargo and bio fields
CREATE OR REPLACE FUNCTION public.get_user_profile_with_type(user_id_param uuid)
RETURNS TABLE(id uuid, display_name text, email text, user_type user_type, system_role app_role, cargo text, bio text)
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $function$
  SELECT 
    p.id,
    p.display_name,
    p.email,
    p.user_type,
    COALESCE(ur.role, 'user'::public.app_role) as system_role,
    p.cargo,
    p.bio
  FROM public.profiles p
  LEFT JOIN public.user_roles ur ON p.id = ur.user_id
  WHERE p.id = user_id_param;
$function$;