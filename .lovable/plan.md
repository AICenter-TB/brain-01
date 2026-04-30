# Plano: Support Center (`/support`) — Tarefas SUPPT01 a SUPPT30

## Visão geral

As 30 tarefas descrevem **uma única página** com 3 zonas funcionais:

1. **Header de busca** — input + botão Search (SUPPT01, SUPPT02)
2. **Cards de acesso rápido** — 5 cartões que pré-configuram um ticket (SUPPT03–SUPPT07) + botão "Open new ticket" (SUPPT08) + bloco "Quick Contact with the IA Center" com 2 botões (SUPPT09–SUPPT11)
3. **Modal "New Ticket"** — formulário completo com 11 campos (SUPPT12–SUPPT22)
4. **Tabela "Called Status"** — histórico de tickets do usuário com 7 colunas (SUPPT23–SUPPT30)

Faz total sentido como conjunto: é uma central de suporte clássica (busca → atalhos → formulário → histórico). Vou seguir o padrão de Help Center que já criamos para FAQ e usar a stack do projeto (React + Tailwind + Shadcn + Edge Functions + RLS).

---

## Backend

### Tabela `support_tickets` (nova)
```text
id              uuid PK
ticket_code     text unique (gerado: "TKT-0001")
user_id         uuid (auth.users)
user_name       text
user_email      text
type            text  -- 'critical' | 'bug' | 'question' | 'ai_agent_request' | 'other'
project_id      uuid nullable (FK projects)
title           text
description     text
page_module     text
priority        text  -- 'low' | 'medium' | 'high'
status          text default 'open'  -- 'open' | 'review' | 'closed'
responsible_id  uuid nullable (auth.users)
attachments     jsonb default '[]'   -- [{name, path, size, type}]
created_at      timestamptz default now()
updated_at      timestamptz default now()
```

### RLS
- `SELECT/INSERT/UPDATE` próprio: `auth.uid() = user_id`
- `ALL` para admin: `has_role(auth.uid(), 'admin')`
- Admin atribui `responsible_id` e atualiza `status` (futuro Backoffice).

### Storage
- Bucket público `support-attachments` para anexos do upload (SUPPT20/21).

### Edge Function `support-tickets-api`
Padrão "Backend Pattern" do projeto (1 função por entidade). Ações:
- `criar` — valida com Zod, gera `ticket_code`, persiste, retorna ticket
- `listar` — retorna tickets do usuário (admin vê todos)
- `buscar` — busca textual em title/description (SUPPT02)
- `atualizar_status` — admin only

Tudo via `entityApi.call('support-tickets-api', ...)` com token opaco — sem chamada direta ao Supabase no front.

---

## Frontend

### Rota
- `/support` em `App.tsx` dentro de `ProtectedRoute`.
- Sidebar: novo item **"Support"** (ícone `LifeBuoy`) abaixo de "Help Center". O card "Support" do FAQ (SUPPT05 cita "See FAQ" — invertido aqui: o card `Usage Question` da Support leva ao FAQ) passa a navegar para `/support`.

### Estrutura de arquivos
```text
src/pages/Support.tsx                     -- página principal
src/components/support/
  SupportSearch.tsx                       -- SUPPT01, SUPPT02
  SupportQuickCard.tsx                    -- card reutilizável (SUPPT03–07)
  SupportContactBlock.tsx                 -- SUPPT09–11
  NewTicketDialog.tsx                     -- modal/form (SUPPT08, SUPPT12–22)
  AttachmentsDropzone.tsx                 -- SUPPT20, SUPPT21
  TicketsTable.tsx                        -- SUPPT23–30
src/hooks/useSupportTickets.ts            -- React Query: list/create
src/lib/validation/supportSchemas.ts      -- Zod
```

### Mapeamento das tarefas → componentes

| ID | Onde | Como |
|---|---|---|
| SUPPT01/02 | `SupportSearch` | `<form onSubmit>` com Input + Button; Enter e clique disparam filtro local na tabela e/ou no FAQ |
| SUPPT03 Critical | `SupportQuickCard` | Abre `NewTicketDialog` com `type='critical'`, `priority='high'` pré-selecionados |
| SUPPT04 Bug | idem | `type='bug'` |
| SUPPT05 Usage Question | idem | `navigate('/faq')` |
| SUPPT06 AI Agent Request | idem | `type='ai_agent_request'` |
| SUPPT07 Others | idem | `type='other'` |
| SUPPT08 Open new ticket | botão `accent` no topo da seção | abre `NewTicketDialog` sem pré-seleção |
| SUPPT09 bloco contato | `SupportContactBlock` | card com 2 botões |
| SUPPT10 Chat with Support | botão | abre `/chat-brain` (chat já existente) |
| SUPPT11 Schedule Service | botão | abre Calendly externo em nova aba (URL configurável; placeholder por enquanto + toast se vazio) |
| SUPPT12 Name | Input `disabled` | preenchido com `userProfile.displayName` |
| SUPPT13 Email | Input `disabled` | preenchido com `userProfile.email` |
| SUPPT14 Type of request | `Select` | opções: Critical / Bug / Question / AI Agent Request / Other |
| SUPPT15 Related project | `Select` | lista de projetos via `useProjects` (já existe) |
| SUPPT16 Title | Input | required, max 120 |
| SUPPT17 Description | `Textarea` | required, multiline, max 2000 |
| SUPPT18 Page/Module | `Select` | enum fixo: Homepage, Projects, Chat-GPT, Slides, BackOffice, PM Dashboard, Help Center, Other |
| SUPPT19 Priority | `Select` | Low / Medium / High |
| SUPPT20/21 Upload | `AttachmentsDropzone` | drag & drop + botão; aceita pdf/img/doc; máx 10MB/arquivo, 5 arquivos; upload para bucket `support-attachments` |
| SUPPT22 Send Ticket | botão submit | desabilitado até validação Zod passar; loading state; toast de sucesso; fecha modal; invalida React Query |
| SUPPT23 Tabela | `TicketsTable` | usa Shadcn Table; ordenada por `created_at desc` |
| SUPPT24–30 Colunas | colunas da tabela | ID (`ticket_code`), Title, Type (badge colorido), Project (nome), Opening Date (formatado), Status (badge), Responsible (nome ou "—") |

### Estado e validação
- Form com `react-hook-form` + Zod (já é padrão do projeto).
- Mensagens de erro abaixo de cada campo.
- Confirmação para descartar formulário se houver mudanças e o usuário fechar o modal.

### Estilo
- Layout Bento: hero+busca, grid 2x3 dos cards rápidos, faixa de contato, tabela.
- Suporte light/dark via tokens semânticos (sem hex puros).
- Mobile-first, breakpoints sm/md/lg.

---

## Pendências / decisões abertas

1. **Schedule Service (SUPPT11)**: ainda não há link de agenda. Vou colocar um placeholder com toast "Coming soon" — pode trocar por uma URL Calendly quando você tiver.
2. **Chat with Support (SUPPT10)**: vou apontar para `/chat-brain` (canal IA atual). Se preferir um chat humano dedicado, me avise.
3. **Coluna Responsible (SUPPT30)**: por enquanto mostra "Unassigned" até criarmos painel admin de atribuição (fora do escopo destes 30 itens).

Posso prosseguir?
