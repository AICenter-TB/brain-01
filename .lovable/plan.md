# Plano — Evoluções do Criador de Slides (Moda v2)

Atinge 5 itens, válidos tanto na página global (`SlidesStandalone.tsx`) quanto dentro do projeto (`Slides.tsx`) e na edge function `moda-slides`.

---

## 1. BUG — Download em 2 cliques

**Causa raiz:** em `handleExport`, o `window.open(data.url, '_blank')` roda **depois** de um `await` na Edge Function. Navegadores (Chrome/Safari) bloqueiam popups que não acontecem na mesma "user gesture" do clique → o 1º clique é bloqueado silenciosamente; só no 2º (já com `exports[format].url` em cache) o link abre.

**Correção:**
- Reaproveitar `job.exports[format].url` se já existir → download imediato sem await.
- Para o 1º export, trocar `window.open` por **download via `<a download>`**:
  ```ts
  const a = document.createElement('a');
  a.href = data.url; a.download = `${canvasName}.${format}`;
  a.rel = 'noopener'; document.body.appendChild(a); a.click(); a.remove();
  ```
- Mostrar spinner no botão durante geração e estado "Baixar PDF/PPTX" (verde) quando já houver URL em cache.

Aplicar em `Slides.tsx` (~linha 357) e `SlidesStandalone.tsx` (mesma função).

---

## 2. Preview dos Slides antes do download

Hoje o usuário só vê o thumbnail do canvas Moda (limitado) e precisa baixar pra conferir.

**Implementação:**
- Novo action na edge `moda-slides`: `get_canvas_thumbnails` que chama `GET /v1/canvases/{id}` da Moda e retorna `slides[].thumbnail_url` (Moda já expõe miniaturas por slide).
- Componente `<SlidePreviewDialog>` (compartilhado pelas 2 páginas) com:
  - Grid de miniaturas (1 por slide) + modo "1 slide grande + navegação ←/→".
  - Botões "Baixar PDF" / "Baixar PPTX" / "Editar via chat" (item 3) / "Abrir no Moda".
- No card do job, botão **Preview** abre o dialog. Botões de download só após preview (mantendo atalho rápido para usuário avançado).

---

## 3. Edição via Chat com preview ao vivo

**Fluxo:**
- Dentro do `<SlidePreviewDialog>`, painel lateral de **Chat** (estilo Chat Brain).
- Mensagem do usuário ("troque o título do slide 3", "deixe a paleta mais escura") → chama `moda-slides` com `action: 'start_job'` reusando o `canvas_id` + `conversation_id` do job atual (a edge já suporta ambos os campos no payload).
- Polling do job com `get_job` + atualização das thumbnails (`get_canvas_thumbnails`) ao final.
- Histórico do chat persistido em nova tabela `moda_chat_messages` (job_id, role, content, created_at) — RLS por `user_id` do job.

Funciona para criação inicial também: se não houver `canvas_id`, primeiro turno do chat dispara `start_job` em modo `create`.

---

## 4. Biblioteca de Designs por Cliente (Brand Kits)

**Modelo de dados (migração):**
- Tabela `client_brand_kits`:
  - `id`, `client_id` (FK `clients`), `name`, `description`,
  - `primary_color`, `secondary_color`, `accent_color`, `font_heading`, `font_body`,
  - `logo_url` (Storage), `reference_files` (jsonb com paths em `moda-uploads`),
  - `design_prompt` (texto livre — vira `design_prompt` no `start_job`),
  - `created_by`, timestamps.
- RLS: SELECT para qualquer usuário autenticado com acesso ao cliente; INSERT/UPDATE/DELETE para admins + IA Center + dono.
- Bucket existente `agent-documents` (público) para logo; refs PPTX vão em `moda-uploads` (privado, já existe).

**UI:**
- Nova aba no AI Center: "Brand Kits" (CRUD completo, com upload de logo + cores em color-picker + upload de PPTX/PDF de referência).
- Nas 2 páginas de slides, novo `<Select>` "Cliente / Brand Kit" no topo do formulário. Ao selecionar:
  - Auto-preenche `design_prompt` com a marca (cores, fontes, tom).
  - Anexa automaticamente os `reference_files` do kit como `attachment_paths` (role=reference).
  - Mostra preview do logo + paleta para confirmar.

Sem necessidade de "programar" nova marca — qualquer admin/IA Center cria via UI.

---

## 5. Importar PDF/DOC para virar apresentação

- Reusar pipeline existente `vectorize-uploaded-document` (já lida com PDF/DOCX + OCR via gpt-4o vision).
- Novo Dropzone "Importar documento" no formulário de criação:
  1. Upload do PDF/DOC para `moda-uploads`.
  2. Edge `moda-slides` action `extract_brief_from_doc` chama `vectorize-uploaded-document` para extrair texto + outline.
  3. Texto extraído é injetado no `prompt` (CONTENT BRIEF) com seções por capítulo/heading.
  4. Usuário revisa o brief gerado antes de clicar "Generate Slides".
- Limite: 50 páginas (mesmo limite do parser). Aviso visual se ultrapassar.

---

## Detalhes Técnicos / Arquivos

**Frontend:**
- `src/pages/Slides.tsx`, `src/pages/SlidesStandalone.tsx` — fix download + integração preview/chat/brand kit/import.
- `src/components/slides/SlidePreviewDialog.tsx` *(novo)* — preview + chat embutido.
- `src/components/slides/BrandKitSelector.tsx` *(novo)*.
- `src/components/ai-center/BrandKitsManagement.tsx` *(novo)* — CRUD no AI Center.
- `src/hooks/useBrandKits.ts` *(novo)*.

**Backend (Edge Functions):**
- `supabase/functions/moda-slides/index.ts` — adicionar actions:
  - `get_canvas_thumbnails` (GET `/v1/canvases/{id}`)
  - `extract_brief_from_doc` (proxy p/ `vectorize-uploaded-document`)
  - Reutilizar `start_job` com `canvas_id`+`conversation_id` para chat de edição.

**Banco (migrações):**
- `client_brand_kits` (+ RLS + trigger `updated_at`).
- `moda_chat_messages` (+ RLS por dono do job).

**QA:**
- Testar download em Chrome/Safari (popup blocker).
- Validar preview com job real em status `succeeded`.
- Validar fluxo de edição via chat preserva `canvas_id`.

---

## Fora de escopo (confirmar antes)
- Edição WYSIWYG inline dos slides (Moda só permite via API/conversa).
- Versionamento visual (manter histórico de canvas_ids antigos) — pode entrar numa v3.

Posso seguir para implementação?
