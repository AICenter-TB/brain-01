# 🧠 Arquitetura RAG & Vetorização - Brain Platform

## Visão Geral

O sistema de **RAG (Retrieval Augmented Generation)** do Brain utiliza o **Supabase** com a extensão **pgvector** para armazenar e consultar embeddings vetoriais, permitindo buscas semânticas inteligentes sobre projetos, documentos e mensagens.

---

## 📊 Tabelas de Vetorização

O sistema utiliza **3 tabelas principais** para armazenar embeddings:

### 1. `documents` - Vetorização de Projetos

**Propósito**: Armazena o conteúdo completo de projetos em formato vetorizado para busca semântica.

| Coluna | Tipo | Descrição |
|--------|------|-----------|
| `id` | `bigint` | Identificador único (auto-increment) |
| `content` | `text` | Conteúdo textual completo do projeto |
| `metadata` | `jsonb` | Metadados extras (nome, cliente, tipo) |
| `embedding` | `vector(1536)` | Vetor de 1536 dimensões (OpenAI text-embedding-3-small) |
| `project_id` | `uuid` | Referência ao projeto original |
| `document_type` | `text` | Tipo do documento (default: `'project'`) |
| `created_at` | `timestamp` | Data de criação |
| `updated_at` | `timestamp` | Data de atualização |

**Fluxo de Vetorização**:
```
Projeto Criado → vectorize-project → OpenAI Embedding API → Salva em documents
```

**Exemplo de Conteúdo**:
```text
Projeto: Cidades Inteligentes
Cliente: Empresa Alpha
Tipo: Open Innovation
Descrição: Projeto de inovação urbana...

Áreas de Escopo: [Automação, IoT, Educação]
Objetivos: [Treinar 500 alunos, Desenvolver protótipos]
Prioridades: [Laboratórios móveis, Parcerias]
Equipe: [João - PM, Maria - Dev]
Etapas: [Planejamento, Execução, Entrega]
```

---

### 2. `message_embeddings` - Vetorização de Mensagens

**Propósito**: Permite busca semântica em conversas dentro dos blocos de mensagens.

| Coluna | Tipo | Descrição |
|--------|------|-----------|
| `id` | `uuid` | Identificador único |
| `message_id` | `uuid` | Referência à mensagem original (`messages`) |
| `embedding` | `vector(1536)` | Vetor da mensagem |
| `created_at` | `timestamp` | Data de criação |

**Fluxo de Vetorização**:
```
Mensagem Enviada → vectorize-message → OpenAI Embedding API → Salva em message_embeddings
```

**Uso Principal**: Chat inteligente (`intelligent-chat`) que busca mensagens relevantes por similaridade semântica.

---

### 3. `project_uploaded_documents` - Documentos Anexados

**Propósito**: Armazena documentos (PDFs, textos, etc.) enviados pelos usuários com seus embeddings.

| Coluna | Tipo | Descrição |
|--------|------|-----------|
| `id` | `uuid` | Identificador único |
| `project_id` | `uuid` | Projeto associado |
| `user_id` | `uuid` | Usuário que fez upload |
| `title` | `text` | Nome do documento |
| `file_path` | `text` | Caminho no storage |
| `file_type` | `text` | MIME type (application/pdf, text/plain) |
| `file_size` | `bigint` | Tamanho em bytes |
| `content` | `text` | Conteúdo extraído do arquivo |
| `embedding` | `vector(1536)` | Vetor do conteúdo |
| `metadata` | `jsonb` | Metadados extras |

**Fluxo de Vetorização**:
```
Upload do Arquivo → upload-document → vectorize-uploaded-document → OpenAI Embedding → Atualiza tabela
```

---

## 🔧 Edge Functions de Vetorização

### `vectorize-project`
Vetoriza o briefing completo de um projeto.

```typescript
// Entrada
{ project_id: "uuid-do-projeto" }

// Processo
1. Busca projeto completo (com joins em todas as tabelas relacionadas)
2. Monta um texto estruturado com todas as informações
3. Chama OpenAI text-embedding-3-small
4. Salva na tabela `documents`
```

### `vectorize-message`
Vetoriza uma mensagem individual.

```typescript
// Entrada
{ messageId: "uuid-da-mensagem" }

// Processo
1. Busca conteúdo da mensagem
2. Gera embedding
3. Salva em `message_embeddings`
```

### `vectorize-uploaded-document`
Vetoriza documentos enviados pelos usuários.

```typescript
// Entrada
{ document_id: "uuid-do-documento" }

// Processo
1. Busca documento no banco
2. Extrai conteúdo (texto de PDF, TXT, etc.)
3. Gera embedding
4. Atualiza `project_uploaded_documents` com embedding + content
```

### `create-embedding`
Função utilitária para criar embeddings avulsos.

```typescript
// Entrada
{ text: "texto para vetorizar" }

// Saída
{ success: true, embedding: [0.032, -0.043, ...] }
```

---

## 🔍 Funções de Busca Semântica

### `match_documents` (Database Function)

Função PostgreSQL que realiza busca vetorial com RLS aplicado.

```sql
CREATE FUNCTION match_documents(
  query_embedding vector(1536),  -- Vetor da pergunta
  match_count integer,           -- Número de resultados
  filter jsonb,                  -- Filtros opcionais
  user_id_param uuid             -- ID do usuário (para RLS)
) RETURNS TABLE(...)
```

**Algoritmo de Similaridade**: Distância cosseno (`<=>`)

```sql
1 - (d.embedding <=> query_embedding) as similarity
```

**Ordenação**: Por similaridade descendente (mais parecido primeiro).

---

### `semantic-search` (Edge Function)

Endpoint para busca semântica de documentos.

```typescript
// Entrada
{
  query: "inovação em educação tecnológica",
  matchCount: 10
}

// Processo
1. Gera embedding da query (OpenAI)
2. Chama match_documents no banco
3. Retorna documentos ordenados por similaridade

// Saída
{
  results: [
    { id: 1, content: "...", similarity: 0.89, project_id: "..." },
    { id: 2, content: "...", similarity: 0.76, project_id: "..." }
  ]
}
```

---

## 🧩 Arquitetura Completa

```
┌─────────────────────────────────────────────────────────────────────┐
│                         FRONTEND (React)                            │
├─────────────────────────────────────────────────────────────────────┤
│  useProjectVectorization  │  SemanticSearch  │  IntelligentChat    │
└──────────────┬────────────────────┬──────────────────┬──────────────┘
               │                    │                  │
               ▼                    ▼                  ▼
┌─────────────────────────────────────────────────────────────────────┐
│                       EDGE FUNCTIONS (Deno)                         │
├─────────────────────────────────────────────────────────────────────┤
│  vectorize-project  │  semantic-search  │  intelligent-chat        │
│  vectorize-message  │  create-embedding │  vectorize-uploaded-doc  │
└──────────────┬────────────────────┬──────────────────┬──────────────┘
               │                    │                  │
               ▼                    ▼                  ▼
┌─────────────────────────────────────────────────────────────────────┐
│                         OPENAI API                                  │
├─────────────────────────────────────────────────────────────────────┤
│              text-embedding-3-small (1536 dimensões)                │
└──────────────┬──────────────────────────────────────────────────────┘
               │
               ▼
┌─────────────────────────────────────────────────────────────────────┐
│                     SUPABASE (PostgreSQL + pgvector)                │
├─────────────────────────────────────────────────────────────────────┤
│  documents  │  message_embeddings  │  project_uploaded_documents   │
│             │                      │                                │
│  embedding  │  embedding           │  embedding                     │
│  vector(1536)                      │  vector(1536)                  │
└─────────────────────────────────────────────────────────────────────┘
```

---

## 📈 Fluxo de RAG Completo

### 1. Indexação (Write Path)

```mermaid
graph LR
    A[Projeto Criado] --> B[vectorize-project]
    B --> C[OpenAI Embedding API]
    C --> D[Salva em documents]
    
    E[Mensagem Enviada] --> F[vectorize-message]
    F --> C
    C --> G[Salva em message_embeddings]
    
    H[Documento Upload] --> I[vectorize-uploaded-document]
    I --> C
    C --> J[Salva em project_uploaded_documents]
```

### 2. Consulta (Read Path)

```mermaid
graph LR
    A[Usuário faz pergunta] --> B[semantic-search]
    B --> C[Gera embedding da pergunta]
    C --> D[match_documents PostgreSQL]
    D --> E[Retorna top K documentos]
    E --> F[Envia contexto para GPT-4o]
    F --> G[Resposta contextualizada]
```

---

## 🛡️ Segurança (RLS)

### Tabela `documents`
- Usuários só veem documentos de projetos onde são membros
- Admins têm acesso total

### Tabela `message_embeddings`
- Acesso apenas para membros dos blocos de mensagens
- Sem permissão de INSERT/UPDATE/DELETE direto (só via Edge Functions)

### Tabela `project_uploaded_documents`
- Usuários só veem documentos de seus projetos
- RLS baseado em `project_id` e membership

---

## 🔑 Secrets Necessárias

| Secret | Uso |
|--------|-----|
| `OPENAI_API_KEY` | Gerar embeddings via OpenAI API |
| `SUPABASE_SERVICE_ROLE_KEY` | Acesso admin ao banco (Edge Functions) |
| `SUPABASE_URL` | URL do projeto Supabase |

---

## 📊 Métricas e Dimensões

| Modelo | Dimensões | Custo | Uso |
|--------|-----------|-------|-----|
| `text-embedding-3-small` | 1536 | ~$0.02/1M tokens | Produção |
| `text-embedding-3-large` | 3072 | ~$0.13/1M tokens | Alta precisão |

**Limite de Tokens por Request**: ~8000 caracteres (para garantir não ultrapassar limite)

---

## 🚀 Hooks do Frontend

### `useProjectVectorization`

```typescript
const { vectorizeProject, searchSimilarProjects, isVectorizing } = useProjectVectorization();

// Vetorizar projeto
await vectorizeProject(projectId);

// Buscar projetos similares
const results = await searchSimilarProjects("inovação educacional", 5);
```

### Componentes de Busca

| Componente | Função |
|------------|--------|
| `SemanticSearch.tsx` | Interface de busca semântica |
| `VectorSearch.tsx` | Busca vetorial em documentos |
| `IntelligentChat.tsx` | Chat com contexto de mensagens |

---

## 📝 Exemplo Prático

### Cenário: Buscar projetos similares a "educação tecnológica"

1. **Usuário digita** a consulta no SemanticSearch
2. **Frontend chama** `semantic-search` Edge Function
3. **Edge Function**:
   - Gera embedding: `[0.032, -0.043, 0.051, ...]`
   - Executa `match_documents` com o vetor
4. **PostgreSQL**:
   - Calcula distância cosseno entre query e todos os documentos
   - Retorna top 10 mais similares
5. **Frontend exibe** resultados ranqueados por relevância

---

## ✅ Checklist de Implementação

- [x] Extensão `pgvector` instalada no schema `extensions`
- [x] Tabela `documents` com coluna `vector(1536)`
- [x] Tabela `message_embeddings` com coluna `vector(1536)`
- [x] Tabela `project_uploaded_documents` com coluna `vector(1536)`
- [x] Função `match_documents` criada
- [x] Edge Functions de vetorização implementadas
- [x] RLS policies configuradas
- [x] Hook `useProjectVectorization` no frontend
- [x] Secret `OPENAI_API_KEY` configurada

---

## 🗄️ Base Externa "The Bakery" (Knowledge Base)

O projeto Brain também integra com uma **base de conhecimento externa** chamada "The Bakery" (projeto Supabase: `iihemzdmqzerxrpgasdj`).

### Tabelas Existentes

| Tabela | Propósito | Embeddings |
|--------|-----------|------------|
| `stg_docs_embedded` | Documentos completos com embeddings para RAG | ✅ Sim |
| `stg_chunks_embedded` | Chunks/fragmentos de documentos para busca precisa | ✅ Sim |
| `stg_docs_minimalista_embedded` | **Metadados leves** (sem embeddings) para listagens rápidas | ❌ Não |

### Uso Correto das Tabelas

```
Listagem/Catálogo → stg_docs_minimalista_embedded (leve, rápido)
Busca RAG/Semântica → stg_chunks_embedded + hybrid_search_chunks
Leitura Completa → stg_docs_embedded (JOIN com chunks)
```

### ⚠️ IMPORTANTE: Views Inexistentes

As seguintes views **NÃO EXISTEM** no banco externo e **NÃO devem ser referenciadas**:

- ❌ `vw_project_catalog` - Nunca foi criada
- ❌ `vw_project_documents` - Nunca foi criada

**Usar sempre consultas diretas às tabelas base.**

### Edge Functions do Bakery

| Função | Propósito |
|--------|-----------|
| `knowledge-chat` | Chat conversacional com RAG sobre a base Bakery |
| `bakery-catalog` | Listagem de projetos/clientes (usa `stg_docs_minimalista_embedded`) |
| `bakery-documents` | Operações CRUD e diagnósticos |
| `bakery-search` | Busca vetorial híbrida (RRF) |

### Funções RPC no Banco Externo

| Função | Propósito |
|--------|-----------|
| `hybrid_search_chunks` | Busca híbrida (vetorial + textual) com RRF scoring |
| `match_bakery_chunks` | Busca vetorial simples |

---

## 🔮 Próximos Passos (Sugestões)

1. **Chunking de documentos longos**: Dividir PDFs grandes em chunks menores
2. **Re-ranking**: Usar modelo de re-rank para melhorar precisão
3. **Hybrid Search**: Combinar busca vetorial + full-text search
4. **Cache de embeddings**: Evitar re-vetorização de conteúdo não alterado
5. **Batch processing**: Vetorizar múltiplos documentos em paralelo
