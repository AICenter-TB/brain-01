
# Plano de Migração para Arquitetura Keyless - Análise Completa

## Resumo Executivo

Após análise extensiva do código, identifiquei **12 arquivos críticos** que ainda utilizam chamadas diretas ao Supabase (`supabase.from()` ou `supabase.auth.getUser()`) e precisam ser migrados para a arquitetura "keyless" via `entityApi` ou `secureClient`.

---

## Problemas Identificados

### Categoria 1: Componentes com Chamadas Diretas ao Supabase (Alta Prioridade)

| Arquivo | Problema | Impacto |
|---------|----------|---------|
| `src/components/PredictiveDashboard.tsx` | Usa `supabase.from('projects')` diretamente | Métricas preditivas não funcionam corretamente |
| `src/components/GeneratedDocuments.tsx` | Usa `supabase.from('agent_documents').delete()` | Exclusão de documentos pode falhar |
| `src/components/admin/StageCompletionRequests.tsx` | Usa `supabase.from()` e `supabase.auth.getUser()` | Aprovações de etapas não funcionam |
| `src/components/pm-dashboard/StageApprovalSection.tsx` | Usa `supabase.from()` e `supabase.auth.getUser()` | Aprovações no dashboard PM quebradas |
| `src/components/pm-dashboard/DocumentApprovalsSection.tsx` | Usa `supabase.auth.getUser()` | Aprovações de documentos falham |
| `src/components/SemanticSearch.tsx` | Usa `supabase.auth.getSession()` | Busca semântica pode não autenticar |
| `src/components/ai-center/AgentTestChat.tsx` | Usa `supabase.auth.getUser()` | Teste de agentes falha |

### Categoria 2: Hooks com Chamadas Diretas (Média Prioridade)

| Arquivo | Problema | Impacto |
|---------|----------|---------|
| `src/hooks/useNotifications.ts` | Usa `supabase.from()` e `supabase.auth.getUser()` em múltiplos lugares | Notificações não carregam/atualizam |
| `src/hooks/useMarketingDashboard.ts` | Usa `supabase.from('marketing_notifications')` e `supabase.from('marketing_documents')` | Dashboard de marketing não carrega dados |
| `src/hooks/useMarketingPlans.ts` | Usa `supabase.from('marketing_plans')` | Planos de marketing não aparecem |

---

## Plano de Correção Detalhado

### Fase 1: Componentes Críticos de Analytics

**1.1 PredictiveDashboard.tsx**
- Substituir `supabase.from('projects')` por `entityApi.projects.list()`
- Processar dados no frontend para cálculos preditivos
- Manter estrutura de `useMemo` para analytics

```text
Antes: supabase.from('projects').select('*, project_stages(*)')
Depois: entityApi.projects.list() + processamento local
```

### Fase 2: Componentes de Aprovação

**2.1 StageCompletionRequests.tsx**
- Criar nova Edge Function `stage-requests-api` ou expandir `stages-api`
- Migrar todas as queries para `entityApi.call()`
- Usar `useSecureAuth()` em vez de `supabase.auth.getUser()`

**2.2 StageApprovalSection.tsx**
- Mesma abordagem do item anterior
- Adicionar ações: `list_requests`, `approve_request`, `reject_request`

**2.3 DocumentApprovalsSection.tsx**
- Criar ações em `documents-api`: `list_approvals`, `approve`, `reject`
- Usar `userId` de `useSecureAuth()`

### Fase 3: Sistema de Notificações

**3.1 useNotifications.ts**
- Criar nova Edge Function `notifications-api` com ações:
  - `listar_mensagens` - lista notificações de mensagens
  - `listar_documentos` - lista notificações de documentos
  - `marcar_lida` - marca notificação como lida
  - `marcar_todas_lidas` - marca todas como lidas
- Manter realtime via Supabase channels (permitido pela arquitetura)

### Fase 4: Dashboard de Marketing

**4.1 useMarketingDashboard.ts e useMarketingPlans.ts**
- Expandir Edge Function existente ou criar `marketing-api` com:
  - `listar_notificacoes`
  - `listar_documentos`
  - `listar_planos`
  - `marcar_notificacao_lida`
  - `criar_notificacao`

### Fase 5: Componentes Auxiliares

**5.1 GeneratedDocuments.tsx**
- Substituir `supabase.from('agent_documents').delete()` por `entityApi.documents.deleteAgentDocument()`
- Já existe na API, apenas precisa ser usado

**5.2 SemanticSearch.tsx**
- Usar tokens do `TokenManager` em vez de `supabase.auth.getSession()`

**5.3 AgentTestChat.tsx**
- Usar `useSecureAuth()` em vez de `supabase.auth.getUser()`

---

## Detalhes Técnicos de Implementação

### Novas Edge Functions Necessárias

```text
1. notifications-api/index.ts
   - Ações: listar_mensagens, listar_documentos, marcar_lida, marcar_todas_lidas
   
2. stage-requests-api/index.ts (ou expandir stages-api)
   - Ações: listar_requests, aprovar, rejeitar
   
3. marketing-api/index.ts
   - Ações: listar_notificacoes, listar_documentos, listar_planos, criar_notificacao
```

### Expansão do entityApi (secureClient.ts)

```text
notifications: {
  listMessageNotifications: () => entityApi.call('notifications-api', 'listar_mensagens'),
  listDocumentNotifications: () => entityApi.call('notifications-api', 'listar_documentos'),
  markAsRead: (id, type) => entityApi.call('notifications-api', 'marcar_lida', { id, type }),
  markAllAsRead: () => entityApi.call('notifications-api', 'marcar_todas_lidas'),
},

stageRequests: {
  list: (projectId?) => entityApi.call('stage-requests-api', 'listar', { project_id: projectId }),
  approve: (requestId) => entityApi.call('stage-requests-api', 'aprovar', { id: requestId }),
  reject: (requestId, reason) => entityApi.call('stage-requests-api', 'rejeitar', { id: requestId, reason }),
},

marketing: {
  listNotifications: () => entityApi.call('marketing-api', 'listar_notificacoes'),
  listDocuments: () => entityApi.call('marketing-api', 'listar_documentos'),
  listPlans: () => entityApi.call('marketing-api', 'listar_planos'),
},
```

---

## Ordem de Execução Recomendada

1. **Correções Rápidas (sem nova Edge Function)**
   - GeneratedDocuments.tsx - já tem API disponível
   - SemanticSearch.tsx - usar TokenManager
   - AgentTestChat.tsx - usar useSecureAuth
   - PredictiveDashboard.tsx - usar entityApi.projects.list()

2. **Criar notifications-api**
   - Implementar Edge Function
   - Migrar useNotifications.ts

3. **Expandir stages-api ou criar stage-requests-api**
   - Implementar ações de aprovação
   - Migrar StageCompletionRequests.tsx
   - Migrar StageApprovalSection.tsx
   - Migrar DocumentApprovalsSection.tsx

4. **Criar marketing-api**
   - Implementar Edge Function
   - Migrar useMarketingDashboard.ts
   - Migrar useMarketingPlans.ts

---

## Benefícios da Migração

- Segurança: Todas as chamadas passam pelo backend com validação de tokens
- Consistência: Padrão único de acesso a dados
- Manutenibilidade: Lógica centralizada nas Edge Functions
- Performance: Possibilidade de cache e otimização no backend
