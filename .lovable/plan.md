
# Plano: Catálogo de Projetos com Arquitetura Híbrida

## Contexto e Limitações

### Cenário Atual
- **Nosso Supabase (Braim):** `dmlbkuaohfxhresubrgo` - temos controle total
- **Supabase Externo (Bakery):** `iihemzdmqzerxrpgasdj` - acesso apenas via `service_role_key` nas Edge Functions
- **Limitação Crítica:** Não podemos criar RPCs, Views ou Triggers no banco do Bakery diretamente

### Problema Identificado
1. A função RPC `match_bakery_chunks` não existe no Bakery
2. O fallback atual busca chunks aleatórios sem ordenação por similaridade
3. Sem busca vetorial funcional, o sistema retorna dados irrelevantes
4. A IA não consegue responder perguntas específicas sobre projetos

---

## Solução em 2 Partes

### PARTE A: Scripts SQL para Execução Manual no Bakery (Opcional, mas Recomendado)

Você executa esses scripts diretamente no SQL Editor do projeto Bakery para habilitar busca vetorial real.

#### Script 1: Função RPC para Busca Vetorial

```sql
-- =====================================================
-- EXECUTAR NO SUPABASE DO BAKERY (iihemzdmqzerxrpgasdj)
-- Acesse: https://supabase.com/dashboard/project/iihemzdmqzerxrpgasdj/sql/new
-- =====================================================

-- Criar extensão pgvector se não existir
CREATE EXTENSION IF NOT EXISTS vector;

-- Função de busca por similaridade de cosseno
CREATE OR REPLACE FUNCTION match_bakery_chunks(
  query_embedding vector(1536),
  match_threshold float DEFAULT 0.3,
  match_count int DEFAULT 50
)
RETURNS TABLE (
  id bigint,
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
SECURITY DEFINER
SET search_path = 'public'
AS $$
BEGIN
  RETURN QUERY
  SELECT
    c.id,
    c.item_id,
    c.chunk_index,
    c.text_chunk,
    c.clean_text,
    c.content,
    c.word_count,
    c.metadata,
    (1 - (c.embedding <=> query_embedding))::float as similarity
  FROM stg_chunks_embedded c
  WHERE c.embedding IS NOT NULL
    AND (1 - (c.embedding <=> query_embedding)) > match_threshold
  ORDER BY c.embedding <=> query_embedding
  LIMIT match_count;
END;
$$;
```

#### Script 2: View Materializada de Catálogo de Projetos (Opcional)

```sql
-- =====================================================
-- VIEW PARA CATÁLOGO DE PROJETOS
-- Atualizar periodicamente com: REFRESH MATERIALIZED VIEW vw_project_catalog;
-- =====================================================

CREATE MATERIALIZED VIEW IF NOT EXISTS vw_project_catalog AS
SELECT 
  projeto_guess as project_name,
  cliente_guess as client_name,
  COUNT(*) as document_count,
  SUM(word_count) as total_words,
  array_agg(DISTINCT tipo_documento) FILTER (WHERE tipo_documento IS NOT NULL) as document_types,
  MIN(created_at) as first_document,
  MAX(created_at) as last_document
FROM stg_docs_embedded
WHERE projeto_guess IS NOT NULL 
  AND projeto_guess != ''
GROUP BY projeto_guess, cliente_guess
ORDER BY document_count DESC;

-- Criar índice para buscas rápidas
CREATE INDEX IF NOT EXISTS idx_project_catalog_project ON vw_project_catalog(project_name);
CREATE INDEX IF NOT EXISTS idx_project_catalog_client ON vw_project_catalog(client_name);
```

#### Script 3: Índice HNSW para Performance (Opcional)

```sql
-- =====================================================
-- ÍNDICE PARA BUSCA VETORIAL RÁPIDA
-- Isso acelera significativamente as buscas por similaridade
-- =====================================================

-- Criar índice HNSW para busca vetorial
CREATE INDEX IF NOT EXISTS idx_chunks_embedding_hnsw 
ON stg_chunks_embedded 
USING hnsw (embedding vector_cosine_ops)
WITH (m = 16, ef_construction = 64);
```

---

### PARTE B: Edge Functions (Implementação no Nosso Supabase)

#### 1. Nova Edge Function: `bakery-catalog`

Função dedicada para listar todos os projetos disponíveis de forma rápida e estruturada.

**Objetivo:** Fornecer um "mapa" da base de conhecimento para:
- Mostrar sidebar com projetos no frontend
- Permitir filtros por projeto/cliente
- Responder perguntas de contagem (quantos projetos temos?)

```text
FLUXO bakery-catalog:
┌─────────────────────────────────────────────────────┐
│  1. Query em stg_docs_embedded                      │
│     → SELECT projeto_guess, cliente_guess,          │
│       COUNT(*), SUM(word_count)                     │
│       GROUP BY projeto_guess, cliente_guess         │
│                                                     │
│  2. Se existir vw_project_catalog (view):           │
│     → Usar view (muito mais rápido)                 │
│                                                     │
│  3. Retornar JSON estruturado:                      │
│     {                                               │
│       projects: [                                   │
│         { name: "Heineken", client: "Heineken",     │
│           documentCount: 45, wordCount: 125000 }    │
│       ],                                            │
│       totalDocuments: 5572,                         │
│       totalProjects: 14,                            │
│       totalClients: 14                              │
│     }                                               │
└─────────────────────────────────────────────────────┘
```

#### 2. Modificar `bakery-search` para Aceitar Filtros

Adicionar suporte a filtros de projeto/cliente para busca focada:

```typescript
// Novos parâmetros aceitos
{
  query: "resumo executivo",
  projectFilter: "Heineken",     // NOVO: filtrar apenas docs deste projeto
  clientFilter: "Heineken",      // NOVO: opcional
  matchCount: 50,
  includeGlobalStats: true
}

// Lógica de filtro
if (projectFilter || clientFilter) {
  // 1. Buscar item_ids dos documentos filtrados
  const filteredDocs = await bakeryClient
    .from('stg_docs_embedded')
    .select('item_id')
    .ilike('projeto_guess', `%${projectFilter}%`);
  
  // 2. Restringir busca de chunks a esses item_ids
  const targetItemIds = filteredDocs.map(d => d.item_id);
  // Query apenas nesses documentos
}
```

#### 3. Atualizar `bakery-chat` para Contexto de Projeto

Otimizar o prompt quando há um projeto selecionado:

```text
## CONTEXTO ESPECÍFICO DO PROJETO: Heineken

Você está respondendo perguntas sobre o projeto "Heineken".
Todos os documentos abaixo são relacionados a este projeto específico.

[Documentos do projeto Heineken apenas]
```

#### 4. Frontend: Sidebar de Projetos + Seletor

```text
┌─────────────────────────────────────────────────────────────────┐
│  📚 Knowledge Base Search                    [The Bakery RAG]  │
├──────────────────┬──────────────────────────────────────────────┤
│                  │                                              │
│  📁 PROJECTS     │   💬 Chat Area                              │
│  ─────────────── │                                              │
│  ▼ Filter:       │   User: Quantos projetos temos?             │
│  ┌────────────┐  │                                              │
│  │ All        ▼│  │   Bot: A base contém **14 projetos**:       │
│  └────────────┘  │   - Heineken (45 docs)                       │
│                  │   - Fleury (32 docs)                         │
│  ○ Heineken (45) │   - J&J (28 docs)                            │
│  ○ Fleury (32)   │   ...                                        │
│  ○ J&J (28)      │                                              │
│  ○ Jacobs UK (15)│   User: Me fale sobre o Heineken             │
│  ○ Hub Minas (12)│                                              │
│  ...             │   Bot: [Resposta focada apenas em docs       │
│                  │         do projeto Heineken]                 │
│  ────────────────│                                              │
│  📊 Total: 5572  │                                              │
│                  │                                              │
└──────────────────┴──────────────────────────────────────────────┘
```

---

## Fluxo de Conversação Inteligente

```text
┌────────────────────────────────────────────────────────────────┐
│                   ORQUESTRAÇÃO INTELIGENTE                     │
├────────────────────────────────────────────────────────────────┤
│                                                                │
│  INÍCIO                                                        │
│  └─> Frontend carrega catálogo (bakery-catalog)                │
│      └─> Exibe sidebar com projetos                            │
│                                                                │
│  PERGUNTA GENÉRICA ("quantos projetos temos?")                │
│  └─> Detecta que é pergunta de contagem                        │
│      └─> Usa dados do catálogo (não precisa buscar chunks)     │
│          └─> Responde instantaneamente                         │
│                                                                │
│  PERGUNTA COM PROJETO ("resumo do Heineken")                  │
│  └─> Detecta menção de projeto                                 │
│      └─> Define projectFilter = "Heineken"                     │
│          └─> bakery-search filtra apenas docs Heineken         │
│              └─> bakery-chat recebe contexto focado            │
│                  └─> Resposta precisa e relevante              │
│                                                                │
│  FOLLOW-UP ("e o orçamento?")                                 │
│  └─> Mantém projectFilter = "Heineken" (estado ativo)          │
│      └─> Busca refinada no mesmo projeto                       │
│          └─> Resposta contextualizada                          │
│                                                                │
│  TROCA DE PROJETO (clica em "Fleury" na sidebar)              │
│  └─> Atualiza projectFilter = "Fleury"                         │
│      └─> Mensagem: "Agora buscando em: Fleury"                 │
│                                                                │
└────────────────────────────────────────────────────────────────┘
```

---

## Arquivos a Criar/Modificar

| Arquivo | Ação | Descrição |
|---------|------|-----------|
| `supabase/functions/bakery-catalog/index.ts` | **Criar** | Nova função para listar projetos/clientes |
| `supabase/functions/bakery-search/index.ts` | **Modificar** | Adicionar filtros de projeto/cliente + fallback melhorado |
| `supabase/functions/bakery-chat/index.ts` | **Modificar** | Otimizar prompt para contexto de projeto específico |
| `supabase/config.toml` | **Modificar** | Registrar nova função bakery-catalog |
| `src/components/backoffice/BakeryKnowledgeSearch.tsx` | **Modificar** | Adicionar sidebar de projetos + seletor |

---

## Benefícios da Solução

1. **Funciona 100% via Edge Functions** - Não depende de criar nada no banco do Bakery
2. **Scripts SQL opcionais** - Se executados, melhoram significativamente a performance
3. **Busca focada** - Filtrar por projeto reduz ruído e melhora relevância
4. **UX melhorada** - Usuário vê projetos disponíveis e pode navegar
5. **Follow-ups inteligentes** - Contexto mantido entre perguntas
6. **Escalável** - Funciona bem mesmo com milhares de documentos

---

## Ordem de Implementação

1. **Criar `bakery-catalog`** - Função simples para listar projetos
2. **Atualizar `bakery-search`** - Adicionar filtros de projeto
3. **Atualizar `bakery-chat`** - Otimizar prompts
4. **Atualizar Frontend** - Sidebar + seletor de projeto
5. **Testar end-to-end**
6. **(Opcional)** Executar scripts SQL no Bakery para busca vetorial real

---

## Scripts SQL - Resumo para Você Executar

Quando estiver pronto, acesse:
**https://supabase.com/dashboard/project/iihemzdmqzerxrpgasdj/sql/new**

E execute os 3 scripts na ordem:
1. `match_bakery_chunks` - Habilita busca vetorial real
2. `vw_project_catalog` - Acelera listagem de projetos
3. `idx_chunks_embedding_hnsw` - Acelera buscas por similaridade
