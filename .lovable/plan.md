

## Plano: Bloco "Generated Documents" para documentos do Chat Brain

### Contexto

O Chat Brain (Knowledge Chat no Backoffice) gera PDFs sob demanda via `generate-knowledge-pdf`, mas atualmente esses documentos sao baixados diretamente sem persistencia. Para implementar o card solicitado, precisamos de duas partes: (1) persistir os documentos gerados pelo Chat Brain vinculados ao projeto, e (2) criar o componente de listagem.

### Diagnostico

- A tabela `agent_documents` ja existe e tem campos adequados (`project_id`, `title`, `content`, `document_type`, `status`, `metadata`).
- O Chat Brain nao salva documentos gerados na base de dados atualmente.
- O componente `GeneratedDocuments.tsx` ja existe mas lista documentos de agentes IA, nao do Chat Brain especificamente.

---

### Etapas de implementacao

#### 1. Persistir documentos do Chat Brain na tabela `agent_documents`

**Arquivo**: `src/components/backoffice/KnowledgeChat.tsx`

Na funcao `handleGeneratePdf` (linha ~327), apos gerar o PDF com sucesso, salvar o registro na tabela `agent_documents` com:
- `project_id`: obtido do contexto do projeto selecionado no sidebar (precisa receber essa info)
- `document_type`: `'chat_brain'`
- `title`: titulo do documento gerado
- `content`: conteudo original da mensagem
- `metadata`: `{ origin: 'chat_brain', session_id: sessionId }`
- `status`: `'generated'`
- `agent_id`: usar um ID fixo/placeholder para "Chat Brain" ou criar um agente virtual

**Desafio**: O KnowledgeChat atualmente nao tem contexto de `project_id`. Sera necessario verificar se o chat esta vinculado a um projeto (via `KnowledgeChatProjectList` ou sidebar) e propagar esse ID.

#### 2. Criar componente `ChatBrainDocuments`

**Novo arquivo**: `src/components/project-details/ChatBrainDocuments.tsx`

Estrutura:
- Card com titulo "Generated Documents" e subtitulo "Documents generated in Chat Brain"
- Query na tabela `agent_documents` filtrada por `project_id` e `document_type = 'chat_brain'` (ou `metadata->origin = 'chat_brain'`)
- Lista de items com:
  - Icone de documento (FileText)
  - Nome do arquivo
  - Badge de tipo (pdf, docx, txt)
  - Data de criacao formatada
  - Botao de visualizar (abre PDF em nova aba)
  - Botao de download
- Estados: loading (skeleton), vazio ("No generated documents yet"), erro, e lista

#### 3. Integrar na pagina ProjectDetails

**Arquivo**: `src/pages/ProjectDetails.tsx`

Adicionar o novo componente `ChatBrainDocuments` como um card separado, posicionado proximo ao bloco "Generated Documents" existente (apos linha ~571), com o mesmo padrao visual de card com header.

#### 4. Alternativa simplificada (recomendada)

Em vez de criar um componente separado, **filtrar e adicionar uma secao dentro do `GeneratedDocuments` existente** que agrupe documentos por origem (`chat_brain` vs `agent`). Isso evita duplicacao e mantem consistencia visual.

---

### Detalhes tecnicos

- **Busca de dados**: Via `secureClient.from('agent_documents')` com filtro `document_type = 'chat_brain'` ou `metadata->>origin = chat_brain`
- **Download**: Usar o `file_url` armazenado ou regenerar PDF via `PDFGenerator`
- **Ordenacao**: `created_at DESC`
- **Badge de tipo**: Extrair extensao do `document_type` ou `metadata.file_type`
- **Skeleton**: 3-4 linhas de skeleton com altura fixa durante loading

### Dependencia critica

O Chat Brain precisa receber e usar o `project_id` ao gerar documentos. Atualmente o `KnowledgeChat` nao tem essa associacao clara. Precisamos:
1. Verificar como o projeto e selecionado no contexto do backoffice
2. Propagar `project_id` para a funcao de geracao de PDF
3. Salvar o registro com `project_id` correto

