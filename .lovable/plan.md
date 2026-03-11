

# Plano: Prompts Dinâmicos por Etapa para Agentes Externos

## Problema
Agentes do tipo `external` usam prompts fixos/hardcoded nas 4 etapas do pipeline Perplexity. O admin não consegue personalizar o comportamento de cada etapa individualmente.

## Solução
Adicionar um campo JSONB `external_prompts` na tabela `agents` para armazenar os 4 prompts configuráveis. No formulário do admin, exibir os 4 campos de prompt quando `agent_type === 'external'`. Na edge function, usar esses prompts customizados em vez dos hardcoded.

## Estrutura do JSONB

```text
external_prompts: {
  context_synthesis: "...",      // Etapa 1: Síntese de contexto
  query_optimization: "...",     // Etapa 2: Otimização de query
  web_research: "...",           // Etapa 3: Instrução para Perplexity
  final_formatting: "..."       // Etapa 4: Formatação final
}
```

## Mudanças

### 1. Migração de banco de dados
- Adicionar coluna `external_prompts jsonb default '{}'` na tabela `agents`.

### 2. Frontend - `AgentFormDialog.tsx`
- Quando `agent_type === 'external'`, esconder o campo "System Prompt" genérico e exibir 4 campos `Textarea` com labels descritivos:
  - **Prompt de Síntese de Contexto** - Como resumir o contexto do projeto
  - **Prompt de Otimização de Query** - Como formatar a query de busca
  - **Prompt de Pesquisa Web** - Instrução enviada ao Perplexity
  - **Prompt de Formatação Final** - Como organizar os resultados
- Cada campo com placeholder explicativo e mapeado ao JSONB.
- Salvar/carregar do campo `external_prompts`.

### 3. Backend - `agents-api/index.ts`
- Aceitar e persistir `external_prompts` nos handlers `criar` e `atualizar`.

### 4. Backend - `generate-agent-chat-response/index.ts`
- No fluxo `external`, substituir os prompts hardcoded pelos valores de `agentData.external_prompts`, com fallback para os textos atuais caso o campo esteja vazio.

```text
Etapa 1: agentData.external_prompts?.context_synthesis || prompt hardcoded atual
Etapa 2: agentData.external_prompts?.query_optimization || prompt hardcoded atual
Etapa 3: agentData.external_prompts?.web_research || prompt hardcoded atual
Etapa 4: agentData.external_prompts?.final_formatting || prompt hardcoded atual
```

## Arquivos modificados
- `supabase/migrations/` — nova migração
- `src/components/ai-center/AgentFormDialog.tsx` — UI condicional com 4 prompts
- `supabase/functions/agents-api/index.ts` — persistir `external_prompts`
- `supabase/functions/generate-agent-chat-response/index.ts` — consumir prompts dinâmicos

