
CREATE OR REPLACE FUNCTION public.match_documents(
  query_embedding extensions.vector,
  match_count integer DEFAULT 10,
  filter jsonb DEFAULT '{}'::jsonb,
  user_id_param uuid DEFAULT NULL::uuid
)
RETURNS TABLE(id bigint, content text, metadata jsonb, project_id uuid, document_type text, similarity double precision)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'extensions'
AS $function$
BEGIN
  RETURN QUERY
  SELECT
    d.id,
    d.content,
    d.metadata,
    d.project_id,
    d.document_type,
    1 - (d.embedding <=> query_embedding) as similarity
  FROM documents d
  INNER JOIN projects p ON d.project_id = p.id
  WHERE 
    (user_id_param IS NULL OR p.user_id = user_id_param)
    AND (filter = '{}' OR d.metadata @> filter)
  ORDER BY d.embedding <=> query_embedding
  LIMIT match_count;
END;
$function$;
