# 📖 How We Read External Data and Use It in Chat — Technical Guide

## Overview

The Brain platform reads knowledge data from **two main sources** and feeds it into AI-powered chats for context-aware responses:

1. **The Bakery Knowledge Base** — An external Supabase project (`iihemzdmqzerxrpgasdj`) containing ~6,500 documents and ~57,000 vectorized chunks from SharePoint.
2. **Internal Project Documents** — Uploaded PDFs, DOCX, images stored in the Brain Supabase project, vectorized via OpenAI embeddings.

This document details how each data source is accessed, processed, and injected into the chat flows.

---

## 📊 Architecture Diagram

```
┌─────────────────────────────────────────────────────────────────────────┐
│                          FRONTEND (React)                               │
├─────────────────────────────────────────────────────────────────────────┤
│  ChatBrain.tsx          │  ProjectChat.tsx        │  KnowledgeChat.tsx  │
│  (Standalone Chat)      │  (Project Chat)         │  (Bakery Chat)      │
│  pages/ChatBrain.tsx    │  pm-dashboard/          │  backoffice/        │
│                         │  ProjectChat.tsx        │  KnowledgeChat.tsx  │
└──────┬──────────────────────────┬───────────────────────┬───────────────┘
       │                          │                       │
       ▼                          ▼                       ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                        EDGE FUNCTIONS (Deno)                            │
├─────────────────────────────────────────────────────────────────────────┤
│  standalone-chat        │  project-chat           │  knowledge-chat     │
│  (General AI + Web)     │  (Project-scoped AI)    │  (Bakery RAG)       │
│                         │                         │                     │
│  bakery-search          │  bakery-chat            │  bakery-catalog     │
│  (Vector + Text search) │  (Guided doc search)    │  (Project listing)  │
│                         │                         │                     │
│  knowledge-sharepoint-  │  generate-agent-chat-   │  semantic-search    │
│  chat (SP explorer)     │  response (Agent flow)  │  (Internal RAG)     │
└──────┬──────────────────────────┬───────────────────────┬───────────────┘
       │                          │                       │
       ▼                          ▼                       ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                         DATA SOURCES                                    │
├──────────────────────┬──────────────────────┬───────────────────────────┤
│  OpenAI API          │  Brain Supabase DB   │  Bakery External DB      │
│  • Embeddings        │  • documents         │  • stg_docs_embedded     │
│  • GPT-5.2 / GPT-5   │  • project_doc_      │  • stg_chunks_embedded   │
│  • gpt-5-search-api  │    chunks            │  • vw_project_catalog    │
│                      │  • project_uploaded_  │  • vw_project_documents  │
│  Lovable AI Gateway  │    documents         │                          │
│  • Chat completions  │  • user_document_    │  RPCs:                   │
│                      │    chunks            │  • hybrid_search_chunks  │
│                      │                      │  • match_bakery_chunks   │
└──────────────────────┴──────────────────────┴───────────────────────────┘
```

---

## 🔑 Data Source 1: The Bakery External Knowledge Base

### Connection Details

| Setting | Value |
|---------|-------|
| **Supabase Project** | `iihemzdmqzerxrpgasdj` |
| **Environment Variables** | `BAKERY_SUPABASE_URL`, `BAKERY_SUPABASE_SERVICE_KEY` |
| **Access Method** | `service_role` key (required because it's an external project) |
| **Critical Rule** | ⚠️ **NEVER ALTER** the base tables (`stg_docs_embedded`, `stg_chunks_embedded`, `stg_docs_minimalista_embedded`) |

### Tables & Views Used

#### `stg_docs_embedded` (~6,582 rows) — Document Metadata

| Column | Type | Purpose |
|--------|------|---------|
| `item_id` | text | Primary key (SharePoint ID) |
| `file_name` | text | Original filename |
| `file_ext` | text | Extension (.pdf, .pptx, etc.) |
| `path_full` | text | Full SharePoint path |
| `tipo_documento` | text | Document type (apresentacao, planilha, etc.) |
| `cliente_guess` | text | Inferred client name |
| `projeto_guess` | text | Inferred project name |
| `tags` | text[] | Tags |
| `word_count` | int | Word count |
| `created_at` | timestamp | Creation date |

#### `stg_chunks_embedded` (~57,260 rows) — Vectorized Chunks

| Column | Type | Purpose |
|--------|------|---------|
| `chunk_id` | uuid | Unique chunk identifier |
| `item_id` | text | Parent document reference |
| `text_chunk` | text | Original chunk text |
| `clean_text` | text | Cleaned text |
| `embedding` | vector(1536) | OpenAI embedding |
| `word_count` | int | Words in chunk |
| `token_count_approx` | int | Approximate token count |

#### Views (Pre-aggregated)

| View | Purpose |
|------|---------|
| `vw_project_catalog` | Aggregated project listing with `doc_count`, `client`, `total_words` |
| `vw_project_documents` | Formatted document inventory with parsed dates |

#### RPC Functions

| Function | Parameters | Purpose |
|----------|------------|---------|
| `hybrid_search_chunks` | `query_embedding`, `query_text`, `match_threshold`, `match_count` | Hybrid vector + text search with RRF scoring |
| `match_bakery_chunks` | `query_embedding`, `match_threshold`, `match_count` | Pure vector similarity search |

---

### How Data Is Read: `bakery-search` Edge Function

This is the **core RAG search engine** for The Bakery knowledge base.

#### Flow (5 Steps)

```
User Query
    │
    ▼
┌──────────────────────────────────────┐
│ Step 1: HyDE (Query Expansion)       │
│ • Sends query to GPT-4o-mini         │
│ • Generates hypothetical document    │
│   that would answer the query        │
│ • This improves embedding quality    │
└──────────┬───────────────────────────┘
           │
           ▼
┌──────────────────────────────────────┐
│ Step 2: Generate Embedding           │
│ • Model: text-embedding-3-small     │
│ • Dimensions: 1536                   │
│ • Creates vector from expanded query │
└──────────┬───────────────────────────┘
           │
           ▼
┌──────────────────────────────────────┐
│ Step 3: Hybrid Search (Parallel)     │
│                                      │
│ Vector Search:                       │
│   hybrid_search_chunks RPC           │
│   Weight: 0.7 in RRF                │
│                                      │
│ Lexical Search:                      │
│   Text matching on clean_text        │
│   Weight: 0.3 in RRF                │
│                                      │
│ Merge: Reciprocal Rank Fusion (k=60)│
└──────────┬───────────────────────────┘
           │
           ▼
┌──────────────────────────────────────┐
│ Step 4: Enrichment (CRITICAL)        │
│                                      │
│ Chunks DON'T have metadata!          │
│ Must JOIN with stg_docs_embedded:    │
│                                      │
│ 1. Extract unique item_ids           │
│ 2. Query stg_docs_embedded for:      │
│    file_name, cliente_guess,         │
│    projeto_guess, tipo_documento     │
│ 3. Merge metadata into each chunk   │
└──────────┬───────────────────────────┘
           │
           ▼
┌──────────────────────────────────────┐
│ Step 5: Re-ranking (Optional)        │
│ • Sends top-K chunks to GPT-4o-mini │
│ • LLM scores relevance 0-10         │
│ • Re-orders by relevance score      │
└──────────┬───────────────────────────┘
           │
           ▼
     Enriched Results
```

#### Configuration Constants

```typescript
const RAG_CONFIG = {
  useHyDE: true,          // Hypothetical Document Embeddings
  vectorWeight: 0.7,      // Vector search weight in RRF
  textWeight: 0.3,        // Text search weight in RRF
  rrfK: 60,               // RRF constant
  useReranking: true,      // LLM re-ranking
  rerankTopK: 10,          // Docs to re-rank
  vectorThreshold: 0.25,  // Min similarity
  maxChunks: 150,         // Max initial chunks
};
```

---

### How Data Is Used in Chat: `knowledge-chat` Edge Function

This is the **conversational RAG interface** for The Bakery data.

#### Intent Detection (Heuristic — No LLM)

The function detects user intent using **regex patterns** before making any API calls:

| Intent | Pattern Examples | Action |
|--------|-----------------|--------|
| `count` | "quantos documentos", "total de docs" | Queries `vw_project_catalog` for counts |
| `list_documents` | "liste docs da Natura", "mostre arquivos" | Queries `vw_project_documents` with filters |
| `list_projects` | "quais projetos", "projetos da Vale" | Queries `vw_project_catalog` |
| `read_document` | "leia o documento X", text in quotes | Fetches chunks for specific document |
| `search` | Any semantic question | Calls `bakery-search` for RAG |

#### Client Detection (Dynamic)

```typescript
// Loads client names from vw_project_catalog on first use
const clients = await bakeryClient
  .from('vw_project_catalog')
  .select('client')
  .not('client', 'is', null)
  .order('doc_count', { ascending: false })
  .limit(200);

// Builds regex for matching "docs da [Cliente]"
const clientsRegex = clients.map(c => escapeRegex(c)).join('|');
```

#### RAG Chat Flow

```
User: "O que a Natura fez em open innovation?"
    │
    ▼
[Intent Detection] → type: 'search' (semantic query)
    │
    ▼
[Call bakery-search] → Returns enriched chunks with metadata
    │
    ▼
[Build Context for LLM]
    │  • System prompt with persona (senior consultant)
    │  • Chunk text + source metadata
    │  • Chat history (last 10 messages)
    │
    ▼
[Send to Lovable AI Gateway] → openai/gpt-5
    │  model: 'openai/gpt-5'
    │  stream: true (SSE)
    │
    ▼
[Stream response to frontend]
    │  • Markdown formatted
    │  • Sources cited inline
```

---

### How Data Is Used in Chat: `bakery-chat` Edge Function

This is a **guided conversational** interface for document discovery.

#### Guided Flow

```
User: "Quero ver documentos do projeto Natura"
    │
    ▼
[Detect intent: busca por nome/período/tipo?]
    │
    ├─ By name → Search stg_docs_embedded.file_name
    ├─ By date → Filter by created_at / filename date extraction
    ├─ By type → Filter by tipo_documento
    └─ General → Full semantic search via bakery-search
    │
    ▼
[Present filtered results]
    │
    ▼
[User selects/refines] → Deeper content retrieval
```

---

## 🔑 Data Source 2: Internal Project Documents

### Tables Used (Brain Supabase)

#### `project_document_chunks` — Chunked Project Documents

| Column | Type | Purpose |
|--------|------|---------|
| `id` | uuid | Chunk ID |
| `document_id` | uuid | Parent document reference |
| `project_id` | uuid | Project scope |
| `chunk_index` | int | Order in document |
| `content` | text | Chunk text |
| `embedding` | vector(1536) | OpenAI embedding |
| `metadata` | jsonb | Source info |

#### `project_uploaded_documents` — Uploaded Files

| Column | Type | Purpose |
|--------|------|---------|
| `id` | uuid | Document ID |
| `project_id` | uuid | Project scope |
| `title` | text | Document name |
| `content` | text | Extracted full text |
| `embedding` | vector(1536) | Document-level embedding |
| `file_type` | text | MIME type |

#### `user_document_chunks` — Personal User Documents

| Column | Type | Purpose |
|--------|------|---------|
| `id` | uuid | Chunk ID |
| `document_id` | uuid | Parent document |
| `user_id` | uuid | Owner |
| `content` | text | Chunk text |
| `embedding` | vector(1536) | Embedding |

#### Database Functions (RPC)

| Function | Purpose |
|----------|---------|
| `match_document_chunks` | Vector search scoped to project/document |
| `match_user_document_chunks` | Vector search scoped to user's personal docs |
| `match_documents` | Legacy vector search on `documents` table |

### Vectorization Pipeline

```
[User uploads PDF/DOCX/Image]
    │
    ▼
[upload-document Edge Function]
    │  • Stores file in Supabase Storage (agent-documents bucket)
    │  • Extracts text via GPT-4o (handles OCR for images)
    │  • Saves to project_uploaded_documents
    │
    ▼
[vectorize-uploaded-document Edge Function]
    │  • Splits content into ~1200-char chunks
    │  • Generates embeddings (text-embedding-3-small, 1536d)
    │  • Saves chunks to project_document_chunks
    │  • Uses EdgeRuntime.waitUntil for async processing
    │  • Batches of 10 chunks
    │  • Tracks progress in DB (3-second polling from frontend)
    │
    ▼
[Chunks ready for RAG search]
```

---

### How Internal Data Is Used in Chat: `project-chat`

The project chat injects **structured project data + document context** into the LLM prompt.

#### Data Injection Flow

```
User opens project chat
    │
    ▼
[Frontend: ProjectChat.tsx]
    │  • Loads full project data (deliverables, tasks, team, stages)
    │  • If user selected documents → runs match_document_chunks RPC
    │  • Builds documentContext string from matching chunks
    │
    ▼
[Sends to project-chat Edge Function]
    │  body: { messages, projectData, documentContext }
    │
    ▼
[Edge Function builds system prompt]
    │
    │  ┌─ Custom prompt from system_settings table
    │  ├─ Structured project context:
    │  │   • Project name, client, type, status, progress
    │  │   • Deliverables with task breakdowns
    │  │   • Team members and roles
    │  │   • Objectives, priorities, scope areas
    │  │   • Stages with dates and completion
    │  └─ Document context (RAG chunks) appended at end
    │
    ▼
[Sends to Lovable AI Gateway]
    model: 'openai/gpt-5.2'
    │
    ▼
[Response with project-aware answers]
```

#### System Prompt Structure

```
[Custom admin prompt (from system_settings)]

[Project Context]
═══════════════════════════════
PROJECT INFORMATION
═══════════════════════════════
- Name: Projeto Alpha
- Client: Natura
- Progress: 67%
...

═══════════════════════════════
DELIVERABLES & TASKS
═══════════════════════════════
📦 1. Research Phase [in_progress] — 45% complete
   • Desktop research [completed]
   • Stakeholder interviews [in_progress]
...

═══════════════════════════════
DOCUMENT CONTEXT (from vectorized project files)
═══════════════════════════════
[Chunk 1 from "briefing.pdf": ...]
[Chunk 2 from "research-report.docx": ...]
...
```

---

### How Internal Data Is Used in Chat: `standalone-chat`

The standalone chat (outside project context) supports **user-uploaded personal documents**.

#### Flow

```
User uploads documents in ChatBrain page
    │
    ▼
[Frontend vectorizes via upload-document + vectorize-uploaded-document]
    │  • Stored in user_document_chunks (scoped to user_id)
    │
    ▼
[User asks question]
    │
    ▼
[Frontend runs match_user_document_chunks RPC]
    │  • Matches query against user's personal document chunks
    │  • Returns top-K relevant chunks
    │
    ▼
[Sends documentContext to standalone-chat Edge Function]
    │
    ▼
[Edge Function appends to system prompt:]
    --- DOCUMENT CONTEXT (from user's vectorized documents) ---
    [chunk content...]
    --- END DOCUMENT CONTEXT ---
```

---

## 🌐 Web Search Integration

Both `standalone-chat` and `project-chat` include **automatic web search routing**.

### Detection: `needsWebSearch()` Function

```
User message
    │
    ▼
[Step 1: Keyword Detection]
    │  • 100+ keywords in PT and EN
    │  • Categories: temporal, finance, news, explicit search, weather
    │  • Example: "cotação do dólar" → triggers web search
    │
    ├─ Match found → Route to web search
    │
    ▼
[Step 2: AI Classification (fallback)]
    │  • Model: google/gemini-2.5-flash-lite
    │  • Prompt: "Reply YES or NO - does this need real-time data?"
    │  • Temperature: 0, max_tokens: 5
    │
    ├─ YES → Route to web search
    └─ NO  → Route to normal chat
```

### Web Search Execution

```
[Route to processWebSearch()]
    │
    ▼
[Call OpenAI gpt-5-search-api]
    │  • Endpoint: api.openai.com/v1/chat/completions
    │  • Model: gpt-5-search-api
    │  • web_search_options: {} (auto)
    │
    ▼
[Extract url_citation annotations]
    │  • Deduplicate source URLs
    │  • Append "Sources:" section
    │
    ▼
[Return response with citations]
```

---

## 🏗️ Data Source 3: SharePoint Live Documents

### `knowledge-sharepoint-chat` Edge Function

This provides **real-time document exploration** directly from SharePoint via Microsoft Graph API.

#### Actions

| Action | Purpose |
|--------|---------|
| `browse` | List drives and folder contents |
| `load-context` | Read `index.md` / `index.json` from selected folder + subfolders |
| `load-catalog` | Read `catalogo.json` from projects folder |
| `find-project` | List project subfolders for matching |
| `load-project-context` | Deep-read a specific project folder's index files |
| `chat` | Stream AI response using loaded document context |

#### Context Building Flow

```
[User navigates SharePoint folders in UI]
    │
    ▼
[load-context action]
    │  1. Lists files in selected folder
    │  2. Finds index.md or index.json (priority: .md > .json)
    │  3. Downloads and extracts text content
    │  4. Recurses into immediate subfolders (max 30)
    │  5. Builds concatenated context string
    │
    ▼
[chat action]
    │  • System prompt: Senior consultant persona
    │  • Document context injected
    │  • Streams via Lovable AI Gateway (openai/gpt-5)
    │
    ▼
[Streamed SSE response to frontend]
```

#### Content Extraction

| File Type | Method |
|-----------|--------|
| `.txt`, `.md`, `.csv`, `.json`, `.xml` | Direct download + text read |
| `.docx`, `.pptx`, `.xlsx`, `.pdf` | Graph API search preview (excerpt) |
| Files > 2MB | Skipped with message |

---

## 🔐 Security & Access Control

### External Bakery DB

- Accessed via `BAKERY_SUPABASE_SERVICE_KEY` (server-side only)
- Never exposed to frontend
- Read-only pattern — no writes to external tables

### Internal Documents

- RLS enforced via `match_document_chunks` (SECURITY DEFINER)
- Project-scoped: `project_id_filter` parameter
- User-scoped: `match_user_document_chunks` filters by `user_id`

### Authentication Flow

```
Frontend → Edge Function
    │
    ├─ project-chat / standalone-chat: Uses baseHandler (entityApi pattern)
    │   • Opaque token + CSRF validation
    │   • JWT recovery from sessoes_opacas
    │
    ├─ knowledge-chat / bakery-*: Uses Supabase auth header
    │   • Authorization: Bearer <jwt>
    │
    └─ knowledge-sharepoint-chat: SharePoint OAuth2 client credentials
        • SHAREPOINT_TENANT_ID, SHAREPOINT_CLIENT_ID, SHAREPOINT_CLIENT_SECRET
```

---

## 📋 Summary: Which Chat Uses What Data

| Chat Interface | Edge Function | Data Sources | AI Model |
|----------------|---------------|--------------|----------|
| **ChatBrain** (standalone) | `standalone-chat` | User's personal docs + optional web search | GPT-5.2 / gpt-5-search-api |
| **Project Chat** | `project-chat` | Project data + uploaded docs + optional web search | GPT-5.2 / gpt-5-search-api |
| **Knowledge Chat** (Bakery) | `knowledge-chat` | Bakery external DB (stg_chunks_embedded) | GPT-5 (streamed) |
| **Bakery Chat** (guided) | `bakery-chat` | Bakery external DB (guided document discovery) | GPT-4o-mini + Bakery search |
| **SharePoint Chat** | `knowledge-sharepoint-chat` | Live SharePoint files (index.md/json) | GPT-5 (streamed) |
| **Agent Chat** | `generate-agent-chat-response` | Project vectors + uploaded docs + Perplexity (external agents) | GPT-4o / Perplexity sonar |

---

## 🔧 Environment Variables Required

| Variable | Used By | Purpose |
|----------|---------|---------|
| `OPENAI_API_KEY` | All RAG functions | Embeddings + web search |
| `LOVABLE_API_KEY` | Chat functions | Lovable AI Gateway access |
| `BAKERY_SUPABASE_URL` | bakery-* functions | External DB connection |
| `BAKERY_SUPABASE_SERVICE_KEY` | bakery-* functions | External DB auth |
| `PERPLEXITY_API_KEY` | generate-agent-chat-response | External agent web research |
| `SHAREPOINT_TENANT_ID` | knowledge-sharepoint-chat | Microsoft Graph auth |
| `SHAREPOINT_CLIENT_ID` | knowledge-sharepoint-chat | Microsoft Graph auth |
| `SHAREPOINT_CLIENT_SECRET` | knowledge-sharepoint-chat | Microsoft Graph auth |
| `SHAREPOINT_SITE_URL` | knowledge-sharepoint-chat | Target SharePoint site |

---

## 📝 Key Design Decisions

1. **Chunk Enrichment Pattern**: Chunks in `stg_chunks_embedded` don't contain client/project metadata. Every search result MUST be enriched by joining with `stg_docs_embedded` via `item_id`.

2. **HyDE for Query Expansion**: Before generating embeddings, the query is expanded into a hypothetical answer document using GPT-4o-mini. This improves semantic matching quality.

3. **Hybrid Search with RRF**: Combines vector similarity (70% weight) with text matching (30% weight) using Reciprocal Rank Fusion, providing better recall than pure vector search.

4. **Intent Detection Without LLM**: The `knowledge-chat` function uses heuristic regex patterns (not LLM calls) for intent classification, making it fast and cost-effective.

5. **Streaming for Long Responses**: SharePoint chat and Knowledge chat use SSE streaming for real-time response delivery.

6. **Automatic Web Search Routing**: Chat functions auto-detect when users need real-time information and route to OpenAI's `gpt-5-search-api` without requiring a manual toggle.

7. **No Truncation Policy**: Document extraction via GPT-4o never truncates content — full text is preserved for accurate RAG retrieval.
