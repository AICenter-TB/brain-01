# Knowledge Chat — BackOffice (`/backoffice`)

Documentação técnica completa do módulo **Knowledge Chat** acessível em `https://brain.thebakery.com/backoffice`.

---

## 1. Visão Geral

O Knowledge Chat é um assistente de IA no estilo ChatGPT integrado ao BackOffice. Ele combina **duas fontes de dados** para responder perguntas sobre projetos de consultoria:

| Fonte | Tipo | Edge Function | Base |
|-------|------|---------------|------|
| **The Bakery** (RAG) | ~57.000 chunks vetorizados de documentos de projetos | `knowledge-chat` | Supabase externo (`BAKERY_SUPABASE_URL`) |
| **SharePoint** | Arquivos em tempo real via Microsoft Graph API | `knowledge-sharepoint-chat` | SharePoint corporativo |

O frontend unifica ambas num chat com streaming, histórico de sessões, upload de arquivos, gravação de áudio e geração de PDF.

---

## 2. Arquitetura de Componentes (Frontend)

### 2.1 Componente Principal: `KnowledgeChat.tsx`

**Localização**: `src/components/backoffice/KnowledgeChat.tsx` (~1360 linhas)

Responsabilidades:
- Gerencia sessões de chat (`knowledge_chat_sessions` / `knowledge_chat_messages`)
- Inicializa conexão SharePoint na montagem
- Envia mensagens com streaming SSE
- Suporta upload de arquivos (PDF, DOCX, TXT, CSV, JSON, XML — máx 10MB)
- Gravação de áudio via `MediaRecorder` + transcrição via `transcribe-audio`
- Ações sobre respostas: copiar, TTS, gerar PDF, expandir, resumir, regenerar

### 2.2 Sidebar de Sessões: `KnowledgeChatSidebar.tsx`

- Lista sessões do usuário da tabela `knowledge_chat_sessions`
- Suporta renomear e excluir sessões (com modal de confirmação)
- Comunicação com o chat via `CustomEvent` (`knowledge-chat-refresh-sessions`, `knowledge-chat-update-title`)

### 2.3 Lista de Projetos: `KnowledgeChatProjectList.tsx`

- Carrega projetos da base The Bakery via `bakery-catalog` (action `list_projects`)
- Utiliza view otimizada `vw_project_catalog`
- Permite filtrar o chat por projeto específico
- Botão "Eye" abre modal de documentos do projeto (`ProjectDocumentsModal`)

---

## 3. Fluxo de Dados — SharePoint

### 3.1 Inicialização (na montagem do componente)

```
Frontend                     knowledge-sharepoint-chat
   │                                │
   ├── action: 'browse' ──────────► │ getAccessToken() → getSiteId() → listDrives()
   │◄─── drives[] ─────────────────┤
   │                                │
   ├── action: 'browse'  ─────────► │ listItems(driveId) → root children
   │   (com driveId)                │
   │◄─── items[] ──────────────────┤
   │                                │
   │   Encontra pasta "03" (Projects)
   │                                │
   ├── action: 'load-catalog' ────► │ listItems → find 'catalogo.json'
   │   (driveId + folderId)         │ extractFileContent(catalogo.json)
   │◄─── { catalog, folders[] } ───┤
```

**Resultado**: O frontend armazena:
- `driveId` — ID do drive SharePoint
- `projectsFolderId` — ID da pasta "03. Projects"
- `projectFolders[]` — Lista de subpastas (projetos)
- `catalogContext` — Conteúdo do `catalogo.json` (até 30.000 chars)

### 3.2 Navegação por Projeto

Quando o usuário menciona um projeto no chat:

1. `tryNavigateToProject()` faz match por palavras do nome da pasta
2. Chama `action: 'load-project-context'` na edge function
3. A edge function:
   - Lista arquivos da pasta do projeto
   - Procura `index.md` ou `index.json` (prioridade para `.md`)
   - Lê o conteúdo via download direto (Graph API `@microsoft.graph.downloadUrl`)
   - Faz o mesmo para subpastas (até 30 subpastas, 1 nível)
4. Retorna o contexto concatenado para injeção no prompt

### 3.3 Extração de Conteúdo de Arquivos

| Tipo de Arquivo | Método |
|-----------------|--------|
| `.txt`, `.md`, `.csv`, `.json`, `.xml`, `.html` | Download direto e leitura como texto |
| `.docx`, `.pptx`, `.xlsx`, `.pdf` | Busca via Graph Search API para extrair `searchResult.summary`; se não disponível, retorna `[Document exists]` |
| Arquivos > 2MB | Ignorados (`[File too large — skipped]`) |

### 3.4 Chat com Contexto SharePoint

```
Frontend                     knowledge-sharepoint-chat
   │                                │
   ├── action: 'chat' ────────────► │
   │   { messages[], folderContext } │
   │                                │ streamAIResponse() →
   │                                │   model: 'openai/gpt-5' (via Lovable AI Gateway)
   │                                │   system prompt com folderContext
   │                                │   stream: true (SSE)
   │◄─── SSE stream ──────────────┤
```

**System Prompt** do SharePoint Chat:
- Persona: Agente de consulta de projetos de consultoria
- Instruções: consultar `catalogo.json`, índices de pastas, responder no idioma do usuário
- Níveis de detalhe: Resumo executivo / Intermediário / Completo
- Regras: nunca exibir links/caminhos, responder no idioma da pergunta

---

## 4. Fluxo de Dados — The Bakery (RAG)

### 4.1 Edge Function: `knowledge-chat`

**Localização**: `supabase/functions/knowledge-chat/index.ts` (~1323 linhas)

Esta é a função principal de busca semântica na base vetorizada.

### 4.2 Detecção de Intenção (sem LLM)

A função usa **regex heurístico** para classificar a mensagem do usuário:

| Intent | Exemplos | Ação |
|--------|----------|------|
| `count` | "quantos documentos da Vale?" | `executeCount()` via `vw_project_catalog` |
| `list_projects` | "liste todos os projetos" | `executeListProjects()` via `vw_project_catalog` |
| `list_documents` | "mostre docs da Natura" | `executeListDocuments()` via `vw_project_documents` |
| `read_document` | "leia o documento X.pdf" | `executeReadDocument()` → busca chunks por `item_id` |
| `search` | Qualquer outro (default) | `executeHybridSearch()` — busca semântica |

**Clientes dinâmicos**: A lista de clientes conhecidos é carregada do banco (`vw_project_catalog`) e usada para construir regex dinâmico de detecção.

### 4.3 Busca Híbrida (`executeHybridSearch`)

Pipeline de busca em cascata (tenta cada etapa, avança se retorna 0 resultados):

```
1. Gerar embedding (text-embedding-3-small, OpenAI)
      │
2. Se projectFilter → RPC `hybrid_search_by_project`
   (vetor 70% + texto 30%, RRF, threshold 0.18, top 50)
      │
3. Se falhou → busca direta nos chunks do projeto
   (item_ids do projeto → stg_chunks_embedded)
      │
4. Se falhou → RPC `hybrid_search_chunks` (busca global)
      │
5. Se falhou → RPC `match_bakery_chunks` (vetor puro)
      │
6. Se falhou → busca por ILIKE em text_chunk/clean_text
```

### 4.4 Enriquecimento de Chunks

Chunks retornados são enriquecidos com metadados do documento pai (`stg_docs_embedded`):
- `file_name` → nome do arquivo
- `cliente_guess` → cliente inferido
- `projeto_guess` → projeto inferido  
- `tipo_documento` → tipo do documento

### 4.5 Geração de Resposta

| Campo | Valor |
|-------|-------|
| **Modelo** | `gpt-4o` (via OpenAI direta) |
| **Temperature** | 0.3 |
| **Max Tokens** | 2000 |
| **Histórico** | Últimas 6 mensagens |

**System Prompt**: Regras absolutas de nunca inventar dados, usar apenas contexto fornecido, respeitar datas dos nomes de arquivos, formatar em Markdown.

### 4.6 Busca Focada por Documentos

Quando o usuário seleciona documentos específicos via `ProjectDocumentsModal`:
- `documentIds[]` é enviado no request
- Todos os chunks desses documentos são buscados diretamente (sem busca semântica)
- Contexto completo é montado e enviado ao LLM

---

## 5. Edge Function: `bakery-catalog`

**Localização**: `supabase/functions/bakery-catalog/index.ts`

Função auxiliar que fornece o "mapa" da base de conhecimento para o frontend:

| Action | Descrição |
|--------|-----------|
| `list_projects` | Lista projetos via `vw_project_catalog` com fallback para `stg_docs_embedded` |
| `list_clients` | Lista clientes únicos agregados |
| `list_project_documents` | Lista documentos de um projeto (paginação ilimitada) |
| `catalog` (default) | Catálogo completo com estatísticas gerais |

Utiliza paginação manual (batches de 1000) para superar o limite de 1000 rows do Supabase.

---

## 6. Tabelas e Views Envolvidas

### 6.1 Base Externa (The Bakery — projeto Supabase separado)

| Tabela/View | Descrição |
|-------------|-----------|
| `stg_docs_embedded` | Documentos completos com metadados (file_name, cliente_guess, projeto_guess, tipo_documento, word_count) |
| `stg_chunks_embedded` | Chunks vetorizados (~57.000), embedding 1536 dim, vinculados por `item_id` |
| `vw_project_catalog` | View otimizada: project, client, doc_count, total_words, last_update |
| `vw_project_documents` | View otimizada: item_id, file_name, tipo_documento, cliente, projeto, word_count, data_formatada |

**RPCs disponíveis**:
- `hybrid_search_by_project(query_embedding, query_text, project_filter, ...)` — busca RRF com filtro
- `hybrid_search_chunks(query_embedding, query_text, ...)` — busca RRF global
- `match_bakery_chunks(query_embedding, ...)` — busca vetorial pura

### 6.2 Base Interna (Brain)

| Tabela | Descrição |
|--------|-----------|
| `knowledge_chat_sessions` | Sessões de chat (user_id, session_id, title) |
| `knowledge_chat_messages` | Mensagens persistidas (user_id, session_id, role, content) |
| `agent_documents` | PDFs gerados pelo Chat Brain são salvos aqui |

---

## 7. Autenticação SharePoint

| Componente | Valor |
|------------|-------|
| **Método** | OAuth 2.0 Client Credentials (Server-to-Server) |
| **Endpoint** | `https://login.microsoftonline.com/{TENANT}/oauth2/v2.0/token` |
| **Scope** | `https://graph.microsoft.com/.default` |
| **Secrets** | `SHAREPOINT_TENANT_ID`, `SHAREPOINT_CLIENT_ID`, `SHAREPOINT_CLIENT_SECRET`, `SHAREPOINT_SITE_URL` |

A autenticação é feita inteiramente no backend (Edge Functions). O frontend não tem acesso a tokens ou credenciais SharePoint.

---

## 8. Limites e Proteções

| Parâmetro | Valor |
|-----------|-------|
| Contexto máximo catálogo | 30.000 chars |
| Contexto máximo projeto | 60.000 chars |
| Contexto total máximo | 80.000 chars |
| Histórico enviado ao LLM | 10 mensagens (SharePoint) / 6 mensagens (Bakery) |
| Mensagem máxima | 8.000 chars |
| Upload máximo | 10MB por arquivo |
| Arquivo SharePoint máximo | 2MB (para extração de conteúdo) |
| Subpastas lidas | Até 30 por pasta |
| Chunks por busca | Top 50 |
| Documentos no contexto RAG | Top 10 |

---

## 9. Funcionalidades do Chat

| Feature | Descrição |
|---------|-----------|
| **Streaming** | Respostas SSE (Server-Sent Events) com typing animation |
| **Upload de Arquivos** | PDF/DOCX extraídos via `vectorize-uploaded-document`; texto lido localmente |
| **Gravação de Áudio** | WebM → base64 → `transcribe-audio` (Whisper) |
| **Text-to-Speech** | `SpeechSynthesisUtterance` nativo (pt-BR, rate 2.5x) |
| **Gerar PDF** | `generate-knowledge-pdf` → download base64 + persiste em `agent_documents` |
| **Expandir** | Reenvia ao LLM pedindo mais detalhes |
| **Resumir** | Reenvia ao LLM pedindo síntese |
| **Regenerar** | Reenvia a mensagem original pedindo perspectiva diferente |
| **Copiar** | Clipboard API |
| **Histórico** | `knowledge_chat_messages` por sessão |
| **Smart Title** | Primeira mensagem vira título da sessão (máx 50 chars) |

---

## 10. Fluxo Completo — Mensagem do Usuário

```
┌──────────────────────────────────────────────────────────────┐
│ USUÁRIO DIGITA MENSAGEM                                      │
└───────────────────────┬──────────────────────────────────────┘
                        │
                        ▼
        ┌───────────────────────────────┐
        │ tryNavigateToProject()        │
        │ Verifica se mencionou projeto │
        │ no SharePoint                 │
        └───────────┬───────────────────┘
                    │
        ┌───────────┴───────────────────┐
        │ SIM                           │ NÃO
        ▼                               ▼
  load-project-context           Usa contexto atual
  (index.md/json das pastas)     (catálogo ou projeto anterior)
        │                               │
        └───────────┬───────────────────┘
                    │
                    ▼
        ┌───────────────────────────────┐
        │ Monta chatHistory             │
        │ (últimas 10 mensagens)        │
        │ + folderContext truncado      │
        └───────────┬───────────────────┘
                    │
                    ▼
        ┌───────────────────────────────┐
        │ POST knowledge-sharepoint-chat│
        │ action: 'chat'               │
        │ Streaming SSE via             │
        │ Lovable AI Gateway (GPT-5)   │
        └───────────┬───────────────────┘
                    │
                    ▼
        ┌───────────────────────────────┐
        │ Parse SSE chunks              │
        │ Atualiza UI em tempo real     │
        │ Persiste em                   │
        │ knowledge_chat_messages       │
        └───────────────────────────────┘
```

---

## 11. Secrets Necessárias

| Secret | Usado em |
|--------|----------|
| `SHAREPOINT_TENANT_ID` | `knowledge-sharepoint-chat`, `sharepoint-api` |
| `SHAREPOINT_CLIENT_ID` | Idem |
| `SHAREPOINT_CLIENT_SECRET` | Idem |
| `SHAREPOINT_SITE_URL` | Idem |
| `BAKERY_SUPABASE_URL` | `knowledge-chat`, `bakery-catalog` |
| `BAKERY_SUPABASE_SERVICE_KEY` | Idem |
| `OPENAI_API_KEY` | `knowledge-chat` (embeddings + GPT-4o) |
| `LOVABLE_API_KEY` | `knowledge-sharepoint-chat` (Lovable AI Gateway / GPT-5) |

---

## 12. Modelos de IA Utilizados

| Contexto | Modelo | Provider |
|----------|--------|----------|
| Chat SharePoint | `openai/gpt-5` | Lovable AI Gateway |
| Chat Bakery (RAG) | `gpt-4o` | OpenAI direta |
| Embeddings | `text-embedding-3-small` (1536 dim) | OpenAI direta |
| Transcrição de áudio | Whisper | via `transcribe-audio` |

---

*Documento gerado em: 07/05/2026*  
*Última atualização da arquitetura: conforme código-fonte atual*
