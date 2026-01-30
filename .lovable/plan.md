

# Plano: Migração de Lovable AI Gateway para OpenAI API

## Visão Geral

Migrar todas as 5 Edge Functions que atualmente usam o Lovable AI Gateway (`ai.gateway.lovable.dev`) para a API oficial da OpenAI (`api.openai.com`), utilizando o modelo **GPT-4o**.

---

## Escopo da Migração

### Funções Afetadas

1. **edit-document-chat** - Chat para edição de documentos
2. **process-message** - Processamento/formatação de mensagens
3. **generate-project-autofill** - Geração automática de dados de projeto
4. **project-chat** - Chat assistente de projetos
5. **intelligent-chat** - Chat inteligente com contexto de mensagens

---

## Alterações Técnicas

### Para cada Edge Function:

| Aspecto | Antes | Depois |
|---------|-------|--------|
| **URL da API** | `https://ai.gateway.lovable.dev/v1/chat/completions` | `https://api.openai.com/v1/chat/completions` |
| **Secret** | `BRAIN_AI_API_KEY` | `OPENAI_API_KEY` |
| **Modelo** | `google/gemini-2.5-flash` | `gpt-4o` |

### Estrutura do Request (permanece compatível)

```typescript
// Antes
const response = await fetch('https://ai.gateway.lovable.dev/v1/chat/completions', {
  headers: { Authorization: `Bearer ${BRAIN_AI_API_KEY}` },
  body: JSON.stringify({ model: 'google/gemini-2.5-flash', messages, ... })
});

// Depois
const response = await fetch('https://api.openai.com/v1/chat/completions', {
  headers: { Authorization: `Bearer ${OPENAI_API_KEY}` },
  body: JSON.stringify({ model: 'gpt-4o', messages, ... })
});
```

---

## Detalhes por Função

### 1. edit-document-chat
- **Propósito**: Editar documentos via chat
- **Mudanças**: URL, secret, modelo
- **Streaming**: Desabilitado (mantém `stream: false`)

### 2. process-message
- **Propósito**: Formatar mensagens com emojis
- **Mudanças**: URL, secret, modelo
- **Parâmetros**: Mantém `temperature: 0.7`, `max_tokens: 200`

### 3. generate-project-autofill
- **Propósito**: Gerar dados de projeto via function calling
- **Mudanças**: URL, secret, modelo
- **Tool Calling**: Compatível com OpenAI (já usa formato correto)

### 4. project-chat
- **Propósito**: Assistente de gestão de projetos
- **Mudanças**: URL, secret, modelo
- **Streaming**: Desabilitado

### 5. intelligent-chat
- **Propósito**: Chat com contexto de blocos/mensagens
- **Mudanças**: URL, secret, modelo
- **Parâmetros**: Mantém `temperature: 0.7`, `max_tokens: 500`

---

## Tratamento de Erros

A estrutura de erros HTTP será ajustada:

| Código | Lovable Gateway | OpenAI API |
|--------|-----------------|------------|
| 429 | Rate limit | Rate limit (igual) |
| 402 | Payment required | N/A (OpenAI usa 429 para quota) |
| 401 | N/A | Invalid API key |

### Novo tratamento:
```typescript
if (response.status === 429) {
  return new Response(JSON.stringify({ 
    error: "Rate limit exceeded. Please try again later." 
  }), { status: 429 });
}
if (response.status === 401) {
  console.error("OpenAI API key is invalid");
  return new Response(JSON.stringify({ 
    error: "AI service configuration error." 
  }), { status: 500 });
}
```

---

## Arquivos a Modificar

1. `supabase/functions/edit-document-chat/index.ts`
2. `supabase/functions/process-message/index.ts`
3. `supabase/functions/generate-project-autofill/index.ts`
4. `supabase/functions/project-chat/index.ts`
5. `supabase/functions/intelligent-chat/index.ts`

---

## Limpeza Pós-Migração

### Secrets no Supabase:
- **Manter**: `OPENAI_API_KEY` (já existe)
- **Opcional remover**: `BRAIN_AI_API_KEY` / `LOVABLE_API_KEY` (se não usados em outro lugar)

---

## Riscos e Mitigações

| Risco | Mitigação |
|-------|-----------|
| Diferenças de resposta entre modelos | GPT-4o é compatível com o formato de resposta |
| Custos diferentes | GPT-4o tem pricing por token (monitorar uso) |
| Function calling | OpenAI suporta nativamente (já implementado) |

---

## Resultado Esperado

Após a migração:
- Todas as chamadas de IA usarão `api.openai.com`
- Modelo `gpt-4o` será utilizado
- Secret `OPENAI_API_KEY` será consumido
- Nenhuma dependência do Lovable AI Gateway

