
# Vetorização de Arquivos + Seleção de Contexto no Chat do Projeto

## Problema Atual

O `ProjectChat` (chat dentro do projeto) envia arquivos como texto bruto truncado (8KB max). PDFs binários retornam apenas metadata sem conteúdo real. Os arquivos do projeto (`project_files`) não são vetorizados automaticamente, então o chat não tem acesso ao conteúdo dos documentos.

## Solução

Três frentes de trabalho:

### 1. Painel de Seleção de Documentos no Chat

Criar um componente `DocumentContextPanel` que aparece como aba/drawer lateral no `ProjectChat`:

- Lista todos os arquivos do projeto (`project_files`)
- Mostra status de vetorização de cada arquivo (pending, processing, completed, failed)
- Checkbox para marcar/desmarcar quais documentos usar como contexto no chat
- Botão para vetorizar arquivos que ainda não foram processados
- Botão para excluir a vetorização de um arquivo (remove chunks do `project_document_chunks`)
- Ao abrir novo chat, documentos vetorizados ficam disponíveis para seleção

### 2. Vetorização sob demanda

A edge function `vectorize-uploaded-document` já existe e funciona. Vamos:

- Adaptar o frontend para chamar essa function passando `project_file_id`
- A function já cria o registro em `project_uploaded_documents` e gera chunks em `project_document_chunks`
- Adicionar ação de "Delete vectorization" que remove chunks e o registro espelho

### 3. Injeção de Contexto RAG no Chat

Modificar o fluxo de envio de mensagem no `ProjectChat`:

- Antes de enviar ao `project-chat` edge function, buscar chunks relevantes via `match_document_chunks` (busca semântica)
- Filtrar apenas pelos `document_id`s dos documentos selecionados pelo usuário
- Injetar os chunks mais relevantes (top 8) como contexto adicional no system prompt
- Modificar a edge function `project-chat` para aceitar um campo `documentContext` e incluí-lo no prompt

## Arquivos a criar/editar

**Novo componente:**
- `src/components/pm-dashboard/DocumentContextPanel.tsx` -- painel com lista de documentos, checkboxes, status de vetorização, botões de ação

**Edições:**
- `src/components/pm-dashboard/ProjectChat.tsx` -- adicionar painel de documentos, lógica de seleção, busca semântica antes de enviar
- `supabase/functions/project-chat/index.ts` -- aceitar `documentContext` e incluir no prompt do LLM

## Detalhes Técnicos

- Busca semântica usa `match_document_chunks` RPC que já existe no banco
- Embedding da query do usuário será feito via `create-embedding` edge function que já existe
- Vetorização usa `vectorize-uploaded-document` existente com `project_file_id`
- Remoção de vetorização: DELETE em `project_document_chunks` + `project_uploaded_documents` onde `metadata->>project_file_id = X`
