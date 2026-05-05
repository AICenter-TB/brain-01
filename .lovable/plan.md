
# Vetorização Resiliente para Documentos Grandes

## Problema

Documentos com 200+ páginas causam timeout na Edge Function porque todo o processamento (extração + embedding de todos os chunks) acontece sincronamente numa única chamada HTTP. O usuário não tem feedback de progresso.

## Solução

Dividir o processamento em **3 fases** com persistência de progresso no banco e polling no frontend.

---

### 1. Adicionar colunas de progresso na tabela `user_vectorized_documents`

```sql
ALTER TABLE user_vectorized_documents
  ADD COLUMN IF NOT EXISTS total_chunks integer DEFAULT 0,
  ADD COLUMN IF NOT EXISTS processed_chunks integer DEFAULT 0;
```

Mesma alteração em `project_uploaded_documents` para o chat de projeto.

### 2. Refatorar a Edge Function `vectorize-uploaded-document`

**Fase A — Extração de texto (rápida):**
- Extrair texto do documento (nativa ou OpenAI OCR)
- Quebrar em chunks
- Salvar `total_chunks` no banco
- Retornar imediatamente com status `202 Accepted` + `document_id`

**Fase B — Embedding em lotes (background via `EdgeRuntime.waitUntil`):**
- Processar embeddings em batches de **10 chunks** por vez
- Após cada batch, atualizar `processed_chunks` no banco
- Se um batch falhar, retry 1x; se falhar de novo, marcar o documento como `partial` (com os chunks já processados disponíveis)

**Fase C — Finalização:**
- Atualizar status para `completed` quando todos os batches terminarem

Fluxo simplificado:

```text
Frontend envia arquivo
  -> Edge Function extrai texto, cria chunks
  -> Salva total_chunks = N, processed_chunks = 0
  -> Retorna 202 { document_id, total_chunks }
  -> EdgeRuntime.waitUntil() processa embeddings em batches de 10
     -> Batch 1: embed chunks 0-9, UPDATE processed_chunks = 10
     -> Batch 2: embed chunks 10-19, UPDATE processed_chunks = 20
     -> ...
     -> Batch N: UPDATE status = 'completed'
```

### 3. Progress bar no frontend (UserDocumentSelectorModal)

- O polling de 5s que já existe (`refetchInterval`) vai capturar `processed_chunks` / `total_chunks`
- Mostrar uma **barra de progresso** ao lado do documento enquanto `extraction_status = 'processing'`
- Ex: "Processing... 45/120 chunks (37%)"
- Quando `completed`, mostrar o badge verde como hoje

### 4. Mesma lógica para ChatBrain (auto-vectorize)

- A chamada de auto-vectorize no `ChatBrain.tsx` já é fire-and-forget (background)
- Apenas ajustar para o novo retorno 202 (não esperar `completed`)
- O modal My Documents mostrará o progresso automaticamente via polling

---

## Arquivos a modificar

| Arquivo | Mudança |
|---------|---------|
| Migration SQL | Adicionar `total_chunks`, `processed_chunks` nas 2 tabelas |
| `supabase/functions/vectorize-uploaded-document/index.ts` | Refatorar `vectorizeUserDocument` e `vectorizeDocument` para usar `EdgeRuntime.waitUntil()` com batches de 10 |
| `src/components/chat/UserDocumentSelectorModal.tsx` | Adicionar barra de progresso para docs em `processing` |
| `src/components/pm-dashboard/DocumentContextPanel.tsx` | Mesma barra de progresso (chat de projeto) |

## Benefícios

- Documentos de 200+ páginas não causam timeout
- Usuário vê progresso em tempo real (chunk por chunk)
- Se falhar no meio, os chunks já processados ficam disponíveis
- Retorno imediato ao usuário (não bloqueia a UI)
