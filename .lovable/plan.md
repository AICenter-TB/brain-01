

## Plano: Knowledge Chat com SharePoint + GPT-5

### Contexto
O Copilot Studio (Direct Line) tem dado problemas de autenticação (`IntegratedAuthenticationNotSupportedInChannel`). Já temos acesso funcional ao SharePoint via `sharepoint-api` (leitura de pastas, drives, upload, download). A ideia é substituir o motor do Copilot por uma arquitetura própria: **SharePoint como fonte de dados + GPT-5 (via Lovable AI Gateway) como motor de IA**.

### Arquitetura Proposta

```text
[KnowledgeChat UI]
       │
       ▼
[Edge Function: knowledge-sharepoint-chat]
       │
       ├── 1. Lista pastas/arquivos do SharePoint (Graph API)
       ├── 2. Baixa conteúdo dos documentos relevantes
       ├── 3. Envia contexto + pergunta do usuário → GPT-5
       └── 4. Retorna resposta ao frontend
```

### Etapas de Implementação

#### 1. Nova Edge Function: `knowledge-sharepoint-chat`
Função centralizada que:
- **Ação `browse`**: Recebe `driveId` e `folderId` opcionais → retorna a árvore de pastas/subpastas/arquivos via Graph API (reutilizando a lógica já existente no `sharepoint-api`).
- **Ação `chat`**: Recebe a mensagem do usuário + contexto da pasta selecionada:
  1. Lista os arquivos da pasta atual no SharePoint.
  2. Para arquivos de texto/Office, baixa o conteúdo via `@microsoft.graph.downloadUrl` e extrai o texto (para `.txt`, `.md`, `.csv` → leitura direta; para `.docx`, `.pptx`, `.xlsx` → usa o endpoint de conversão do Graph: `/content?format=pdf` ou o preview text).
  3. Monta um prompt com a lista de arquivos + conteúdo extraído como contexto.
  4. Chama o GPT-5 via Lovable AI Gateway (`https://ai.gateway.lovable.dev/v1/chat/completions`) com `LOVABLE_API_KEY`.
  5. Retorna a resposta da IA ao frontend.

#### 2. Atualizar `KnowledgeChat.tsx`
- Remover dependência do Copilot (`copilot-chat`, Direct Line, MSAL).
- Adicionar um **explorador de pastas** lateral (ou no sidebar existente) que carrega a árvore do SharePoint usando a ação `browse`.
- O usuário seleciona uma pasta → os documentos daquela pasta são usados como contexto.
- O input de chat envia a mensagem para a nova Edge Function com o `driveId` + `folderId` selecionados.
- O input fica **sempre habilitado** (sem depender de auth Microsoft).

#### 3. Leitura de Conteúdo de Documentos
O Graph API oferece formas de extrair texto:
- **Arquivos de texto** (`.txt`, `.md`, `.csv`): download direto e leitura do body.
- **Documentos Office** (`.docx`, `.pptx`): usar o endpoint `/content` para baixar o binário e extrair texto, ou usar o endpoint de preview `/preview` que retorna HTML.
- **PDFs**: Mais complexo — opções incluem usar o text disponível no metadata de busca do SharePoint (`search` retorna snippets) ou enviar o download URL para o modelo de IA processar.
- **Estratégia inicial**: Focar em arquivos de texto e usar o **search do SharePoint** como fallback para indexar o conteúdo de documentos Office (o Graph search já faz OCR/extração).

#### 4. Detalhes Técnicos

| Item | Detalhe |
|---|---|
| **IA** | GPT-5 via Lovable AI Gateway (`openai/gpt-5`) |
| **Auth SharePoint** | Client Credentials já configuradas (secrets existentes) |
| **Auth Usuário** | Não necessária — a Edge Function usa as credenciais de serviço |
| **Streaming** | Sim, SSE token-by-token para UX fluida |
| **Histórico** | Mantém a tabela `knowledge_chat_messages` existente |
| **Modelo** | `google/gemini-3-flash-preview` (default recomendado, mais rápido) |

#### 5. Arquivos a Criar/Modificar

| Arquivo | Ação |
|---|---|
| `supabase/functions/knowledge-sharepoint-chat/index.ts` | **Criar** — nova Edge Function |
| `supabase/config.toml` | **Editar** — registrar a nova função |
| `src/components/backoffice/KnowledgeChat.tsx` | **Editar** — trocar motor Copilot por chamada à nova função |
| `src/hooks/useMicrosoftAuth.ts` | Manter para SSO opcional, mas não bloquear o chat |

### Benefícios
- Elimina dependência do Copilot Studio e seus problemas de autenticação.
- Controle total sobre o prompt e o comportamento da IA.
- Acesso direto aos documentos do SharePoint que já funciona.
- Streaming de respostas para melhor UX.

