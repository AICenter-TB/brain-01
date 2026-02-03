
# Plano: Knowledge Chat Fluído - Produção

## Análise do Estado Atual

### O que já existe (e funciona bem)
1. **Infraestrutura no Bakery** (banco externo):
   - Índices HNSW para busca vetorial (~10x mais rápido que IVFFlat)
   - Índices GIN Trigram para busca fuzzy
   - Função RPC `hybrid_search_chunks` com RRF (Reciprocal Rank Fusion)
   - Função RPC `match_bakery_chunks` (fallback simples)
   - Views: `vw_project_catalog` e `vw_project_documents`

2. **Edge Functions Existentes**:
   - `bakery-intelligent-router` (~988 linhas) - **muito complexo**, com muitos fallbacks
   - `bakery-search` (~815 linhas) - HyDE + Busca Híbrida + Re-ranking
   - `bakery-documents` (~819 linhas) - Listagem, leitura, diagnóstico

3. **Secrets Configurados**:
   - `BAKERY_SUPABASE_URL` ✅
   - `BAKERY_SUPABASE_SERVICE_KEY` ✅
   - `OPENAI_API_KEY` ✅

### Problema Principal
O `bakery-intelligent-router` tem:
- 4+ camadas de fallback que confundem a lógica
- Código duplicado com `bakery-search`
- Complexidade excessiva para manter e debugar
- Latência alta devido a múltiplas estratégias encadeadas

---

## Nova Arquitetura: Simplificação Radical

### Princípio: "Uma função, um propósito"

```text
┌─────────────────────────────────────────────────────────────────────┐
│  FRONTEND (KnowledgeChat.tsx)                                       │
│  • Chat simples com histórico local                                 │
│  • Citações de documentos clicáveis                                 │
│  • Loading state elegante                                           │
└────────────────────────────┬────────────────────────────────────────┘
                             │
                             ▼
┌─────────────────────────────────────────────────────────────────────┐
│  EDGE FUNCTION: knowledge-chat (NOVA - ~300 linhas)                 │
│  ─────────────────────────────────────────────────────────────────  │
│                                                                     │
│  FASE 1: Intent Heurístico (sem LLM)                               │
│  ┌─────────────────────────────────────────────────────────────┐   │
│  │ Regex/keywords para detectar:                                │   │
│  │ • "quantos" / "contagem" → count                             │   │
│  │ • "liste" / "mostre documentos" → list_documents             │   │
│  │ • "projetos disponíveis" → list_projects                     │   │
│  │ • "leia" / "abra" / "conteúdo de" → read_document            │   │
│  │ • Fallback → search (RAG completo)                           │   │
│  └─────────────────────────────────────────────────────────────┘   │
│                                                                     │
│  FASE 2: Execução (SQL direto ou RAG)                              │
│  ┌─────────────────────────────────────────────────────────────┐   │
│  │ Fast-Path (SQL direto):                                      │   │
│  │ • count: SELECT COUNT(*) FROM vw_project_documents           │   │
│  │ • list_documents: SELECT * FROM vw_project_documents LIMIT N │   │
│  │ • list_projects: SELECT * FROM vw_project_catalog            │   │
│  │                                                              │   │
│  │ Full-Path (RAG):                                             │   │
│  │ • search: HyDE → Embedding → hybrid_search_chunks            │   │
│  │ • read_document: JOIN chunks por item_id                     │   │
│  └─────────────────────────────────────────────────────────────┘   │
│                                                                     │
│  FASE 3: Resposta Natural (gpt-4o)                                 │
│  ┌─────────────────────────────────────────────────────────────┐   │
│  │ • Formatar contexto para o LLM                               │   │
│  │ • Aplicar regras anti-alucinação                             │   │
│  │ • Gerar resposta conversacional                              │   │
│  └─────────────────────────────────────────────────────────────┘   │
│                                                                     │
└────────────────────────────┬────────────────────────────────────────┘
                             │
                             ▼
┌─────────────────────────────────────────────────────────────────────┐
│  BANCO EXTERNO: The Bakery (PostgreSQL + pgvector)                  │
│  • stg_docs_embedded (5.500+ documentos)                            │
│  • stg_chunks_embedded (52.000+ chunks)                             │
│  • vw_project_catalog, vw_project_documents (views)                 │
│  • hybrid_search_chunks (RPC)                                       │
└─────────────────────────────────────────────────────────────────────┘
```

---

## Fluxo por Tipo de Pergunta

### 1. Contagem (Fast-Path)
```text
Usuário: "Quantos docs tem o projeto Vale?"

→ Intent: count (regex: "quantos")
→ SQL: SELECT COUNT(*) FROM vw_project_documents WHERE projeto ILIKE '%Vale%'
→ Resultado: 45
→ LLM formata: "O projeto Vale possui 45 documentos na base."
→ Custo: ~$0.01 (sem embedding, LLM mínimo)
```

### 2. Listagem (Fast-Path)
```text
Usuário: "Liste 10 documentos de 2025"

→ Intent: list_documents (regex: "liste")
→ SQL: SELECT file_name, tipo_documento FROM stg_docs_embedded 
       WHERE created_at >= '2025-01-01' LIMIT 10
→ LLM formata lista em Markdown
→ Custo: ~$0.01
```

### 3. Busca Semântica (RAG Completo)
```text
Usuário: "O que os documentos falam sobre sustentabilidade?"

→ Intent: search (fallback)
→ HyDE: Gera documento hipotético (gpt-4o-mini)
→ Embedding: text-embedding-3-small
→ RPC: hybrid_search_chunks (vetorial + léxico + RRF)
→ Resultado: 15 chunks de 5 documentos
→ LLM: Gera resposta com citações [Documento.pdf]
→ Custo: ~$0.04
```

### 4. Leitura de Documento
```text
Usuário: "Explique o documento Sustentabilidade-Vale.pdf"

→ Intent: read_document (regex: "explique", "leia", "abra")
→ SQL: SELECT item_id FROM stg_docs_embedded WHERE file_name ILIKE '%Sustentabilidade%'
→ SQL: SELECT text_chunk FROM stg_chunks_embedded WHERE item_id = X ORDER BY chunk_index
→ Reconstrução do documento completo
→ LLM: Gera resumo estruturado
→ Custo: ~$0.06 (documento grande)
```

---

## Arquivos a Criar/Modificar

| Arquivo | Ação | Linhas Est. |
|---------|------|-------------|
| `supabase/functions/knowledge-chat/index.ts` | **CRIAR** | ~300 |
| `src/components/backoffice/KnowledgeChat.tsx` | **CRIAR** | ~200 |
| `src/pages/DashboardBackOffice.tsx` | **MODIFICAR** | +30 |
| `supabase/config.toml` | **MODIFICAR** | +3 |

### Funções a Manter (diagnóstico/utilitárias)
- `bakery-documents` - Útil para testes e diagnóstico
- `bakery-search` - Pode ser chamada pelo knowledge-chat
- `create-embedding` - Utilitária compartilhada

### Funções a Descontinuar (após validação)
- `bakery-intelligent-router` - Substituída por `knowledge-chat`
- `bakery-chat` - Redundante
- `bakery-catalog` - Lógica incorporada em `knowledge-chat`

---

## Detalhes Técnicos

### 1. Intent Heurístico (sem LLM)

```typescript
function detectIntent(query: string): Intent {
  const q = query.toLowerCase().trim();
  
  // Contagem
  if (/^quantos?|contagem|total de|número de/.test(q)) {
    return { type: 'count', confidence: 0.95 };
  }
  
  // Listagem de documentos
  if (/^liste|mostre.*doc|traga.*doc|quais doc|exiba.*arquivo/.test(q)) {
    return { type: 'list_documents', confidence: 0.9 };
  }
  
  // Listagem de projetos
  if (/^liste.*projeto|quais projeto|projetos disponíveis/.test(q)) {
    return { type: 'list_projects', confidence: 0.9 };
  }
  
  // Leitura/resumo de documento específico
  if (/leia|abra|conteúdo de|explique.*documento|resuma|resumo de/.test(q)) {
    return { type: 'read_document', confidence: 0.85 };
  }
  
  // Fallback: busca semântica
  return { type: 'search', confidence: 0.7 };
}
```

### 2. Orçamento de Tokens (Context Window: 128k)

```text
┌─────────────────────────────────────────────────────────────────────┐
│  SISTEMA (5.000 tokens)                                             │
│  • Prompt de sistema com regras anti-alucinação                     │
│  • Metadados do projeto ativo                                       │
└─────────────────────────────────────────────────────────────────────┘
┌─────────────────────────────────────────────────────────────────────┐
│  HISTÓRICO (6.000 tokens máx)                                       │
│  • Últimos 6 turnos (user + assistant)                              │
│  • Truncar mensagens > 1.000 tokens                                 │
└─────────────────────────────────────────────────────────────────────┘
┌─────────────────────────────────────────────────────────────────────┐
│  CONTEXTO RAG (25.000 tokens máx)                                   │
│  • Top 10-15 chunks por relevância                                  │
│  • Metadados do documento pai                                       │
└─────────────────────────────────────────────────────────────────────┘
┌─────────────────────────────────────────────────────────────────────┐
│  OUTPUT (4.000 tokens máx)                                          │
│  • Respostas típicas: 500-2.000 tokens                              │
└─────────────────────────────────────────────────────────────────────┘

TOTAL USADO: ~40.000 tokens (31% do limite)
MARGEM: ~88.000 tokens livres
```

### 3. Prompt Anti-Alucinação

```text
Você é um assistente da base de conhecimento "The Bakery".

## REGRA ABSOLUTA: ANTI-ALUCINAÇÃO
• NUNCA invente dados que não estejam no CONTEXTO abaixo
• Se não encontrar a informação: "Não encontrei isso na base."
• SEMPRE cite o documento fonte: [Nome-do-Arquivo.pdf]
• Números e estatísticas: use APENAS os fornecidos

## FORMATAÇÃO
• Responda em Português (Brasil)
• Use Markdown: títulos, listas, negrito
• Para resumos: Resumo Executivo → Pontos-Chave → Fontes

## CONTEXTO ATUAL
Projeto Selecionado: {activeProject || "Nenhum"}
Total de Documentos: {docCount}

---
DADOS RECUPERADOS:
{contextFromDatabase}
---
```

### 4. Interface do Chat (KnowledgeChat.tsx)

```typescript
interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  sources?: DocumentSource[];  // Citações
  timestamp: Date;
}

interface DocumentSource {
  fileName: string;
  project: string;
  similarity?: number;
}
```

Features do componente:
- Histórico local (useState, máx 50 mensagens)
- Loading com skeleton/dots animation
- Citações clicáveis (abre modal de documento)
- Suporte a Markdown (FormattedText)
- Scroll automático para última mensagem
- Input com submit via Enter

---

## Custo Estimado por Tipo de Operação

| Operação | Chamadas LLM | Custo Aprox. | Latência |
|----------|--------------|--------------|----------|
| Contagem | 1 (gpt-4o) | ~$0.008 | 1-2s |
| Listagem | 1 (gpt-4o) | ~$0.01 | 1-2s |
| Leitura (doc pequeno) | 1 (gpt-4o) | ~$0.02 | 2-3s |
| Leitura (doc grande) | 1 (gpt-4o) | ~$0.06 | 3-5s |
| Busca RAG | 2 (mini + 4o) | ~$0.04 | 3-4s |

**Média por mensagem**: ~$0.03 (3 centavos USD)

---

## Ordem de Implementação

### Passo 1: Criar Edge Function `knowledge-chat`
- Intent heurístico (sem LLM)
- Fast-path para count/list
- Integração com `hybrid_search_chunks`
- Geração de resposta (gpt-4o)

### Passo 2: Criar componente `KnowledgeChat.tsx`
- Interface de chat limpa
- Histórico local
- Loading states
- Citações de documentos

### Passo 3: Integrar no BackOffice
- Nova aba "Knowledge Base"
- Import do componente

### Passo 4: Testar end-to-end
- Contagem: "quantos docs tem o projeto X?"
- Listagem: "liste 10 documentos de 2025"
- Busca: "o que falam sobre tecnologia?"
- Leitura: "explique o documento Y"

### Passo 5: Remover funções legadas
- Após validação completa
- `bakery-intelligent-router` → DELETE
- `bakery-chat` → DELETE

---

## Garantias de Fluidez

| Requisito | Solução |
|-----------|---------|
| Chat mantém contexto | Últimos 6 turnos no histórico |
| Não parece search engine | LLM formata respostas naturais |
| Follow-ups funcionam | "E só de 2025?" → reusa filtros |
| Contagem precisa | SQL direto, sem LLM inventar números |
| Anti-alucinação | Prompt rigoroso + dados do contexto apenas |

---

## Resultado Final Esperado

O usuário poderá:
- ✅ Perguntar "quantos docs tem o projeto Vale?" → Resposta rápida e precisa
- ✅ Pedir "liste documentos de 2025" → Lista formatada
- ✅ Buscar "o que falam sobre tecnologia?" → RAG com citações
- ✅ Solicitar "explique o documento X" → Resumo estruturado
- ✅ Fazer follow-ups naturais → Contexto mantido

**Sensação**: "Estou conversando com um ChatGPT que conhece meus documentos."
