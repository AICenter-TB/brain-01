
# Melhorias no Knowledge Chat (BackOffice)

Plano para os 5 itens pedidos. Tudo concentrado em `src/components/backoffice/KnowledgeChat.tsx`, `supabase/functions/vectorize-uploaded-document/index.ts` e `supabase/functions/knowledge-sharepoint-chat/index.ts`.

---

## 1. Chat lê imagens coladas (paste) e anexadas

Hoje o anexar/colar de imagem não funciona — o `accept` não inclui imagens e não há handler de paste.

- Adicionar handler `onPaste` no `<Textarea>` que detecta `event.clipboardData.items` do tipo `image/*`, converte para File e roteia pelo mesmo fluxo de anexo.
- No `handleFileSelect`: novo branch `isImage` (png, jpg, jpeg, webp, gif) que:
  - Lê a imagem como **base64 data URL** (sem chamar o vectorizer).
  - Salva no `FileAttachment` num campo novo `imageDataUrl`.
- Atualizar `accept` do `<input type="file">` para incluir `image/png,image/jpeg,image/webp,image/gif` além dos atuais.
- No preview de anexos, mostrar **thumbnail** quando for imagem (em vez do ícone genérico).
- No `handleSubmit`, quando houver imagens anexadas, mandar para a Edge Function um array `images: string[]` (data URLs) junto com `messages` e `folderContext`.

Backend `knowledge-sharepoint-chat` (action `chat`):
- Aceitar campo opcional `images: string[]`.
- Quando presente, transformar a última mensagem do usuário em formato multimodal do AI Gateway:
  ```
  { role: 'user', content: [
      { type: 'text', text: <texto> },
      ...images.map(url => ({ type: 'image_url', image_url: { url } }))
  ]}
  ```
- Modelo já usa `openai/gpt-5` (suporta visão). Manter.

---

## 2. Leitura de imagens dentro de PDF

Hoje `vectorize-uploaded-document` extrai texto nativo via `unpdf` e **só** faz fallback de visão se o texto vier vazio (< 50 chars). Resultado: PDFs com texto + imagens (gráficos, prints, slides escaneados) entregam só o texto e ignoram as imagens.

Mudanças em `extractTextWithOpenAI` e no fluxo principal:

- Adicionar nova função `extractImagesFromPdfWithOpenAI` que **sempre** roda para PDFs (em paralelo com a extração nativa), pedindo ao modelo para descrever **apenas imagens, gráficos, diagramas e tabelas visuais** página a página, ignorando texto já lido.
- Concatenar o resultado: `texto_nativo + "\n\n## Conteúdo visual extraído\n" + descricao_imagens`.
- Para PDFs grandes (> limite), pular essa segunda passada e cair no fluxo OCR full atual.
- Atualizar `extractionMethod` para `native_pdf+vision` quando ambos rodarem, para rastreamento.
- Garantir que o prompt da extração de visão diga explicitamente: descrever números, eixos, legendas e textos dentro das imagens.

Isso resolve o caso reportado em que imagens dentro do PDF não estavam sendo lidas.

---

## 3. Aumentar campo de digitação

No `<Textarea>` do chat input:
- `min-h-[44px]` → `min-h-[88px]` (3 linhas iniciais).
- `max-h-[200px]` → `max-h-[320px]`.
- `rows={1}` → `rows={3}`.
- Manter o auto-resize já existente em `useEffect([input])`.
- Ajustar alinhamento dos botões laterais (Anexar / Mic / Enviar) para ficarem alinhados em **bottom** com `items-end` (já está) e padding consistente.

---

## 4. Ler outros tipos de arquivo (.xls, .doc, .pdf, .png, .jpeg)

Hoje o `accept` é `.pdf,.txt,.md,.docx,.doc,.json,.csv,.xml`. Faltam imagens e `.xls/.xlsx` no front (o backend já trata `.xlsx`).

- `ACCEPTED_FILE_TYPES` passa a ser:
  `.pdf,.txt,.md,.docx,.doc,.xlsx,.xls,.pptx,.json,.csv,.xml,.png,.jpg,.jpeg,.webp,.gif`
- `isOfficeDoc` passa a incluir `.xls` (legado). No vectorizer, `.xls` cai naturalmente no fallback OpenAI (mesma rota do `.xlsx`).
- Imagens não vão para o vectorizer — vão direto como anexo multimodal (item 1).
- Atualizar tooltip "Attach file (PDF, TXT, DOCX)" → "Attach files (PDF, Office, images, txt, csv...)".

---

## 5. Arrastar arquivos para o chat (drag-and-drop)

- Envolver o container do input (`<form>` + área de mensagens, ou só a região inferior) com handlers `onDragEnter / onDragOver / onDragLeave / onDrop`.
- Estado `isDraggingFile`. Quando true, mostrar **overlay** sobre a área do chat com borda tracejada e mensagem "Drop files to attach".
- No `onDrop`, pegar `e.dataTransfer.files` e reaproveitar a mesma função `handleFileSelect` (refatorada para aceitar `FileList` direto, não só evento).
- Bloquear drop quando `isLoading` ou `isProcessingFile`.

---

## Detalhes técnicos

**Tipos atualizados (`FileAttachment`):**
```ts
interface FileAttachment {
  name: string;
  type: string;
  size: number;
  content?: string;        // texto extraído (PDF/Office/txt)
  imageDataUrl?: string;   // novo: data URL para imagens
}
```

**Fluxo de envio:**
- Texto extraído continua sendo concatenado em `messageContent` (já existe).
- `imageDataUrl`s são separados em `images: string[]` e enviados num campo paralelo no body.

**Edge Function `knowledge-sharepoint-chat`:**
- Validar `images` (máx 4, cada uma ≤ ~5 MB em data URL — limite do gateway).
- Quando tiver imagens, montar último `messages[-1]` multimodal como descrito.
- Resto do streaming SSE permanece igual (sem mudança no front de leitura).

**Edge Function `vectorize-uploaded-document`:**
- Nova função `extractImagesFromPdfWithOpenAI` usando `/v1/responses` com mesmo `file_id` já enviado, prompt focado só em conteúdo visual.
- Para evitar duplo upload, reaproveitar o `fileId` quando a passada de visão acontece junto da OCR. Quando o nativo deu certo e queremos só visão, fazer o upload do PDF uma vez para a passada de visão.
- Limite: pular a passada de visão se PDF > 4 MB (custo/tempo).

**Sem mudanças de banco**, sem novos secrets — `OPENAI_API_KEY` e `LOVABLE_API_KEY` já existem.

---

## Arquivos afetados

- `src/components/backoffice/KnowledgeChat.tsx` — paste, drag-drop, input maior, accept ampliado, thumbnails de imagem, envio de `images`.
- `supabase/functions/knowledge-sharepoint-chat/index.ts` — aceitar `images`, montar mensagem multimodal.
- `supabase/functions/vectorize-uploaded-document/index.ts` — segunda passada de visão para PDFs com imagens.

Posso seguir e implementar?
