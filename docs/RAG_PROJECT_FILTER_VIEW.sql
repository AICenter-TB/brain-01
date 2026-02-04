-- ============================================
-- VIEW OTIMIZADA PARA RAG COM FILTRO POR PROJETO
-- Banco Externo: The Bakery (iihemzdmqzerxrpgasdj)
-- ============================================
-- 
-- OBJETIVO: Criar view que une chunks com metadados de documentos
-- para permitir filtragem eficiente por projeto/cliente durante busca RAG
--
-- EXECUTAR NO: Supabase Dashboard do projeto The Bakery > SQL Editor
--

-- ============================================
-- 1. VIEW: vw_chunks_with_metadata
-- ============================================
-- Une chunks com metadados do documento pai para filtros eficientes

CREATE OR REPLACE VIEW vw_chunks_with_metadata AS
SELECT 
  c.id AS chunk_id,
  c.item_id,
  c.chunk_index,
  c.text_chunk,
  c.clean_text,
  c.content,
  c.word_count,
  c.embedding,
  c.metadata AS chunk_metadata,
  c.created_at AS chunk_created_at,
  -- Document metadata
  d.id AS doc_id,
  d.title AS doc_title,
  d.projeto_guess AS project_name,
  d.cliente_guess AS client_name,
  d.tipo_documento AS doc_type,
  d.extensao AS file_extension,
  d.metadata AS doc_metadata
FROM stg_chunks_embedded c
LEFT JOIN stg_docs_embedded d ON c.item_id = d.id;

-- Comentário na view
COMMENT ON VIEW vw_chunks_with_metadata IS 
  'View otimizada que une chunks com metadados de documentos para RAG filtrado por projeto/cliente';

-- ============================================
-- 2. FUNÇÃO: hybrid_search_by_project
-- ============================================
-- Busca híbrida com filtro opcional por projeto

CREATE OR REPLACE FUNCTION hybrid_search_by_project(
  query_embedding vector(1536),
  query_text text,
  project_filter text DEFAULT NULL,
  client_filter text DEFAULT NULL,
  match_threshold float DEFAULT 0.20,
  match_count int DEFAULT 30,
  k_constant int DEFAULT 60
)
RETURNS TABLE (
  chunk_id text,
  item_id text,
  chunk_index int,
  text_chunk text,
  clean_text text,
  content text,
  word_count int,
  chunk_metadata jsonb,
  doc_title text,
  project_name text,
  client_name text,
  doc_type text,
  vector_similarity float,
  text_rank float,
  rrf_score float,
  search_source text
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  query_normalized text;
BEGIN
  query_normalized := lower(trim(query_text));
  
  RETURN QUERY
  WITH 
  -- Busca Vetorial com filtro de projeto
  vector_search AS (
    SELECT 
      c.id::text AS chunk_id,
      c.item_id,
      c.chunk_index,
      c.text_chunk,
      c.clean_text,
      c.content,
      c.word_count,
      c.metadata AS chunk_metadata,
      d.title AS doc_title,
      d.projeto_guess AS project_name,
      d.cliente_guess AS client_name,
      d.tipo_documento AS doc_type,
      (1 - (c.embedding <=> query_embedding))::float AS v_similarity,
      ROW_NUMBER() OVER (ORDER BY c.embedding <=> query_embedding) AS v_rank
    FROM stg_chunks_embedded c
    LEFT JOIN stg_docs_embedded d ON c.item_id = d.id
    WHERE 
      c.embedding IS NOT NULL
      AND (1 - (c.embedding <=> query_embedding)) > match_threshold
      -- Filtros opcionais
      AND (project_filter IS NULL OR d.projeto_guess ILIKE '%' || project_filter || '%')
      AND (client_filter IS NULL OR d.cliente_guess ILIKE '%' || client_filter || '%')
    ORDER BY c.embedding <=> query_embedding
    LIMIT match_count * 2
  ),
  
  -- Busca Textual com filtro de projeto
  text_search AS (
    SELECT 
      c.id::text AS chunk_id,
      c.item_id,
      c.chunk_index,
      c.text_chunk,
      c.clean_text,
      c.content,
      c.word_count,
      c.metadata AS chunk_metadata,
      d.title AS doc_title,
      d.projeto_guess AS project_name,
      d.cliente_guess AS client_name,
      d.tipo_documento AS doc_type,
      (CASE 
        WHEN c.text_chunk ILIKE '%' || query_normalized || '%' THEN 1.0
        WHEN c.clean_text ILIKE '%' || query_normalized || '%' THEN 0.9
        WHEN c.content ILIKE '%' || query_normalized || '%' THEN 0.8
        ELSE 0.0
      END)::float AS t_rank_score,
      ROW_NUMBER() OVER (ORDER BY 
        CASE 
          WHEN c.text_chunk ILIKE '%' || query_normalized || '%' THEN 1
          WHEN c.clean_text ILIKE '%' || query_normalized || '%' THEN 2
          ELSE 3
        END
      ) AS t_rank
    FROM stg_chunks_embedded c
    LEFT JOIN stg_docs_embedded d ON c.item_id = d.id
    WHERE 
      (c.text_chunk ILIKE '%' || query_normalized || '%'
       OR c.clean_text ILIKE '%' || query_normalized || '%'
       OR c.content ILIKE '%' || query_normalized || '%')
      -- Filtros opcionais
      AND (project_filter IS NULL OR d.projeto_guess ILIKE '%' || project_filter || '%')
      AND (client_filter IS NULL OR d.cliente_guess ILIKE '%' || client_filter || '%')
    LIMIT match_count * 2
  ),
  
  -- Combinar com RRF
  combined AS (
    SELECT
      COALESCE(v.chunk_id, t.chunk_id) AS chunk_id,
      COALESCE(v.item_id, t.item_id) AS item_id,
      COALESCE(v.chunk_index, t.chunk_index) AS chunk_index,
      COALESCE(v.text_chunk, t.text_chunk) AS text_chunk,
      COALESCE(v.clean_text, t.clean_text) AS clean_text,
      COALESCE(v.content, t.content) AS content,
      COALESCE(v.word_count, t.word_count) AS word_count,
      COALESCE(v.chunk_metadata, t.chunk_metadata) AS chunk_metadata,
      COALESCE(v.doc_title, t.doc_title) AS doc_title,
      COALESCE(v.project_name, t.project_name) AS project_name,
      COALESCE(v.client_name, t.client_name) AS client_name,
      COALESCE(v.doc_type, t.doc_type) AS doc_type,
      COALESCE(v.v_similarity, 0)::float AS vector_similarity,
      COALESCE(t.t_rank_score, 0)::float AS text_rank,
      (
        COALESCE(1.0 / (k_constant + v.v_rank), 0) * 0.7 +
        COALESCE(1.0 / (k_constant + t.t_rank), 0) * 0.3
      )::float AS rrf_score,
      CASE 
        WHEN v.chunk_id IS NOT NULL AND t.chunk_id IS NOT NULL THEN 'hybrid'
        WHEN v.chunk_id IS NOT NULL THEN 'vector'
        ELSE 'text'
      END AS search_source
    FROM vector_search v
    FULL OUTER JOIN text_search t ON v.chunk_id = t.chunk_id
  )
  
  SELECT 
    combined.chunk_id,
    combined.item_id,
    combined.chunk_index,
    combined.text_chunk,
    combined.clean_text,
    combined.content,
    combined.word_count,
    combined.chunk_metadata,
    combined.doc_title,
    combined.project_name,
    combined.client_name,
    combined.doc_type,
    combined.vector_similarity,
    combined.text_rank,
    combined.rrf_score,
    combined.search_source
  FROM combined
  ORDER BY combined.rrf_score DESC
  LIMIT match_count;
END;
$$;

-- ============================================
-- 3. ÍNDICES PARA OTIMIZAR FILTROS
-- ============================================

-- Índice para filtro por projeto (case-insensitive)
CREATE INDEX IF NOT EXISTS idx_docs_projeto_lower 
ON stg_docs_embedded(lower(projeto_guess));

-- Índice para filtro por cliente (case-insensitive)
CREATE INDEX IF NOT EXISTS idx_docs_cliente_lower 
ON stg_docs_embedded(lower(cliente_guess));

-- ============================================
-- 4. PERMISSÕES
-- ============================================

GRANT SELECT ON vw_chunks_with_metadata TO service_role;
GRANT EXECUTE ON FUNCTION hybrid_search_by_project TO service_role;

-- ============================================
-- 5. TESTE DA FUNÇÃO
-- ============================================
-- Exemplo de uso (substitua o embedding por um real):
--
-- SELECT * FROM hybrid_search_by_project(
--   '[0.1, 0.2, ...]'::vector(1536),
--   'inovação sustentável',
--   'Natura',  -- project_filter
--   NULL,      -- client_filter (opcional)
--   0.20,      -- match_threshold
--   20         -- match_count
-- );
