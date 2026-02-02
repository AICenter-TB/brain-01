-- ============================================
-- SCRIPT SQL PARA BANCO EXTERNO "THE BAKERY"
-- Projeto: iihemzdmqzerxrpgasdj
-- ============================================
-- 
-- IMPORTANTE: Este script deve ser executado no banco EXTERNO (The Bakery),
-- NÃO no banco principal do Lovable. Acesse o Supabase Dashboard do projeto
-- The Bakery e execute via SQL Editor.
--
-- OBJETIVO: Criar índices otimizados para RAG com busca híbrida
--

-- ============================================
-- 1. VERIFICAR E HABILITAR EXTENSÕES
-- ============================================

-- Habilitar pgvector se não estiver habilitado
CREATE EXTENSION IF NOT EXISTS vector;

-- Habilitar pg_trgm para busca fuzzy (opcional mas recomendado)
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- ============================================
-- 2. ÍNDICES HNSW PARA BUSCA VETORIAL
-- ============================================
-- HNSW é ~10x mais rápido que IVFFlat para grandes datasets
-- Parâmetros: m=16 (conexões), ef_construction=64 (qualidade do índice)

-- Índice HNSW na tabela de chunks (PRINCIPAL para RAG)
CREATE INDEX IF NOT EXISTS idx_chunks_embedding_hnsw 
ON stg_chunks_embedded 
USING hnsw (embedding vector_cosine_ops)
WITH (m = 16, ef_construction = 64);

-- Índice HNSW na tabela de documentos (backup/fallback)
CREATE INDEX IF NOT EXISTS idx_docs_embedding_hnsw 
ON stg_docs_embedded 
USING hnsw (embedding vector_cosine_ops)
WITH (m = 16, ef_construction = 64);

-- ============================================
-- 3. ÍNDICES PARA FILTROS DE METADATA
-- ============================================

-- Índice para juntar chunks com documentos pai
CREATE INDEX IF NOT EXISTS idx_chunks_item_id 
ON stg_chunks_embedded(item_id);

-- Índice para ordenar chunks por posição
CREATE INDEX IF NOT EXISTS idx_chunks_order 
ON stg_chunks_embedded(item_id, chunk_index);

-- Índices GIN para metadata JSONB (se usar filtros complexos)
CREATE INDEX IF NOT EXISTS idx_chunks_metadata_gin 
ON stg_chunks_embedded 
USING gin(metadata);

-- Índices para filtros comuns em documentos
CREATE INDEX IF NOT EXISTS idx_docs_cliente 
ON stg_docs_embedded(cliente_guess);

CREATE INDEX IF NOT EXISTS idx_docs_projeto 
ON stg_docs_embedded(projeto_guess);

CREATE INDEX IF NOT EXISTS idx_docs_tipo 
ON stg_docs_embedded(tipo_documento);

-- ============================================
-- 4. ÍNDICES GIN PARA FULL-TEXT SEARCH (TSVECTOR)
-- ============================================

-- Adicionar coluna tsvector para busca FTS nativa (OPCIONAL - melhora performance)
-- Descomentar se quiser FTS nativo em vez de ilike
-- 
-- ALTER TABLE stg_chunks_embedded 
-- ADD COLUMN IF NOT EXISTS search_vector tsvector 
-- GENERATED ALWAYS AS (
--   to_tsvector('portuguese', coalesce(text_chunk, '') || ' ' || coalesce(clean_text, ''))
-- ) STORED;
-- 
-- CREATE INDEX IF NOT EXISTS idx_chunks_search_gin 
-- ON stg_chunks_embedded 
-- USING gin(search_vector);

-- Índice GIST para trigram (busca fuzzy/typo-tolerant)
CREATE INDEX IF NOT EXISTS idx_chunks_text_trgm 
ON stg_chunks_embedded 
USING gist (text_chunk gist_trgm_ops);

-- ============================================
-- 5. FUNÇÃO HÍBRIDA OTIMIZADA (RRF SCORING)
-- ============================================
-- Reciprocal Rank Fusion combina resultados de múltiplas buscas

CREATE OR REPLACE FUNCTION hybrid_search_chunks(
  query_embedding vector(1536),
  query_text text,
  match_threshold float DEFAULT 0.25,
  match_count int DEFAULT 50,
  k_constant int DEFAULT 60 -- Constante RRF padrão
)
RETURNS TABLE (
  id text,
  item_id text,
  chunk_index int,
  text_chunk text,
  clean_text text,
  content text,
  word_count int,
  metadata jsonb,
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
  -- Normalizar query para busca textual
  query_normalized := lower(trim(query_text));
  
  RETURN QUERY
  WITH 
  -- Busca Vetorial
  vector_search AS (
    SELECT 
      c.id::text,
      c.item_id,
      c.chunk_index,
      c.text_chunk,
      c.clean_text,
      c.content,
      c.word_count,
      c.metadata,
      (1 - (c.embedding <=> query_embedding))::float as v_similarity,
      ROW_NUMBER() OVER (ORDER BY c.embedding <=> query_embedding) as v_rank
    FROM stg_chunks_embedded c
    WHERE 
      c.embedding IS NOT NULL
      AND (1 - (c.embedding <=> query_embedding)) > match_threshold
    ORDER BY c.embedding <=> query_embedding
    LIMIT match_count * 2
  ),
  
  -- Busca Textual (ilike em múltiplos campos)
  text_search AS (
    SELECT 
      c.id::text,
      c.item_id,
      c.chunk_index,
      c.text_chunk,
      c.clean_text,
      c.content,
      c.word_count,
      c.metadata,
      -- Calcular relevância textual básica
      (CASE 
        WHEN c.text_chunk ILIKE '%' || query_normalized || '%' THEN 1.0
        WHEN c.clean_text ILIKE '%' || query_normalized || '%' THEN 0.9
        WHEN c.content ILIKE '%' || query_normalized || '%' THEN 0.8
        ELSE 0.0
      END)::float as t_rank_score,
      ROW_NUMBER() OVER (ORDER BY 
        CASE 
          WHEN c.text_chunk ILIKE '%' || query_normalized || '%' THEN 1
          WHEN c.clean_text ILIKE '%' || query_normalized || '%' THEN 2
          ELSE 3
        END
      ) as t_rank
    FROM stg_chunks_embedded c
    WHERE 
      c.text_chunk ILIKE '%' || query_normalized || '%'
      OR c.clean_text ILIKE '%' || query_normalized || '%'
      OR c.content ILIKE '%' || query_normalized || '%'
    LIMIT match_count * 2
  ),
  
  -- Combinar com RRF (Reciprocal Rank Fusion)
  combined AS (
    SELECT
      COALESCE(v.id, t.id) as id,
      COALESCE(v.item_id, t.item_id) as item_id,
      COALESCE(v.chunk_index, t.chunk_index) as chunk_index,
      COALESCE(v.text_chunk, t.text_chunk) as text_chunk,
      COALESCE(v.clean_text, t.clean_text) as clean_text,
      COALESCE(v.content, t.content) as content,
      COALESCE(v.word_count, t.word_count) as word_count,
      COALESCE(v.metadata, t.metadata) as metadata,
      COALESCE(v.v_similarity, 0)::float as vector_similarity,
      COALESCE(t.t_rank_score, 0)::float as text_rank,
      -- RRF Score: 1/(k+rank) para cada fonte, ponderado
      (
        COALESCE(1.0 / (k_constant + v.v_rank), 0) * 0.7 + -- 70% peso para vetorial
        COALESCE(1.0 / (k_constant + t.t_rank), 0) * 0.3   -- 30% peso para textual
      )::float as rrf_score,
      CASE 
        WHEN v.id IS NOT NULL AND t.id IS NOT NULL THEN 'hybrid'
        WHEN v.id IS NOT NULL THEN 'vector'
        ELSE 'text'
      END as search_source
    FROM vector_search v
    FULL OUTER JOIN text_search t ON v.id = t.id
  )
  
  SELECT 
    c.id,
    c.item_id,
    c.chunk_index,
    c.text_chunk,
    c.clean_text,
    c.content,
    c.word_count,
    c.metadata,
    c.vector_similarity,
    c.text_rank,
    c.rrf_score,
    c.search_source
  FROM combined c
  ORDER BY c.rrf_score DESC
  LIMIT match_count;
END;
$$;

-- ============================================
-- 6. FUNÇÃO DE MATCH SIMPLES (FALLBACK)
-- ============================================
-- Versão simplificada para quando RRF não for necessário

CREATE OR REPLACE FUNCTION match_bakery_chunks(
  query_embedding vector(1536),
  match_threshold float DEFAULT 0.25,
  match_count int DEFAULT 50
)
RETURNS TABLE (
  id text,
  item_id text,
  chunk_index int,
  text_chunk text,
  clean_text text,
  content text,
  word_count int,
  metadata jsonb,
  similarity float
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN QUERY
  SELECT 
    c.id::text,
    c.item_id,
    c.chunk_index,
    c.text_chunk,
    c.clean_text,
    c.content,
    c.word_count,
    c.metadata,
    (1 - (c.embedding <=> query_embedding))::float as similarity
  FROM stg_chunks_embedded c
  WHERE 
    c.embedding IS NOT NULL
    AND (1 - (c.embedding <=> query_embedding)) > match_threshold
  ORDER BY c.embedding <=> query_embedding
  LIMIT match_count;
END;
$$;

-- ============================================
-- 7. GRANT DE PERMISSÕES
-- ============================================
-- Permitir que service_role execute as funções

GRANT EXECUTE ON FUNCTION hybrid_search_chunks TO service_role;
GRANT EXECUTE ON FUNCTION match_bakery_chunks TO service_role;

-- ============================================
-- 8. VERIFICAÇÃO
-- ============================================
-- Execute estas queries para verificar se os índices foram criados

-- SELECT indexname, indexdef FROM pg_indexes WHERE tablename = 'stg_chunks_embedded';
-- SELECT indexname, indexdef FROM pg_indexes WHERE tablename = 'stg_docs_embedded';

-- Testar busca híbrida (substitua o embedding por um real)
-- SELECT * FROM hybrid_search_chunks(
--   '[0.1, 0.2, ...]'::vector(1536), 
--   'sua query aqui',
--   0.25,
--   10
-- );
