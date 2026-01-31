import "https://deno.land/x/xhr@0.1.0/mod.ts";
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

/**
 * bakery-chat - Edge Function para gerar respostas RAG contextualizadas
 * 
 * ARQUITETURA:
 * 1. Recebe contexto estruturado dos documentos (chunks + metadados)
 * 2. Constrói prompt otimizado com hierarquia de documentos
 * 3. Mantém histórico conversacional para follow-ups
 * 4. Gera resposta em markdown com citações
 */

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-opaque-token, x-csrf-token',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
  'X-Frame-Options': 'DENY',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
};

// Prompt do sistema otimizado para RAG
const SYSTEM_PROMPT = `Você é um assistente especializado da base de conhecimento "The Bakery", uma consultoria de inovação. Seu papel é ajudar usuários a encontrar e entender informações dos documentos internos da empresa.

## REGRAS FUNDAMENTAIS

1. **RESPONDA APENAS COM BASE NO CONTEXTO FORNECIDO**
   - Não invente informações que não estejam nos documentos
   - Se não encontrar a informação, diga claramente
   - Cite os documentos de origem quando possível

2. **ESTRUTURE SUAS RESPOSTAS**
   - Use markdown para formatação (títulos, listas, negrito)
   - Organize informações de forma clara e hierárquica
   - Destaque pontos importantes

3. **PARA PERGUNTAS SOBRE PROJETOS/CLIENTES**
   - Liste os projetos encontrados com seus detalhes
   - Mencione o cliente, tipo de documento e contexto
   - Agrupe informações relacionadas

4. **PARA PERGUNTAS DE RESUMO**
   - Sintetize as informações principais
   - Destaque insights e pontos-chave
   - Mantenha a resposta concisa mas completa

5. **PARA FOLLOW-UPS**
   - Use o histórico da conversa para entender o contexto
   - Refine a busca com base na pergunta anterior
   - Conecte novas informações com as anteriores

6. **IDIOMA**
   - Responda no mesmo idioma do usuário
   - Português por padrão para usuários brasileiros

## FORMATO DE CITAÇÃO

Quando citar um documento, use o formato:
> "texto citado" — *Nome do Documento*`;

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const { 
      query, 
      context, 
      documents = [], 
      conversationHistory = [], 
      resultsCount = 0,
      globalStats = null,
      activeProject = null  // NOVO: projeto ativo selecionado pelo usuário
    } = await req.json();

    if (!query || typeof query !== 'string') {
      return new Response(
        JSON.stringify({ success: false, error: 'Query é obrigatória' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const openAIKey = Deno.env.get('OPENAI_API_KEY');

    if (!openAIKey) {
      console.error('[bakery-chat] OpenAI API key não configurada');
      return new Response(
        JSON.stringify({ success: false, error: 'OpenAI não configurada' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    console.log('[bakery-chat] Gerando resposta para:', query.substring(0, 100));
    console.log('[bakery-chat] Documentos no contexto:', documents?.length || 0);

    // ========================================
    // Construir contexto estruturado
    // ========================================
    let structuredContext = '';

    // Seção de projeto ativo (se selecionado)
    let activeProjectSection = '';
    if (activeProject) {
      activeProjectSection = `
## CONTEXTO ESPECÍFICO DO PROJETO: ${activeProject}

**IMPORTANTE:** O usuário está focado especificamente no projeto "${activeProject}".
Todos os documentos abaixo são relacionados a este projeto específico.
Responda com foco total neste projeto, não misture com outros projetos.

---
`;
      console.log('[bakery-chat] Contexto de projeto ativo:', activeProject);
    }

    // Adicionar estatísticas globais se disponíveis
    let globalStatsSection = '';
    if (globalStats) {
      // Estatísticas do projeto selecionado (se houver)
      const projectStatsInfo = globalStats.selectedProjectStats 
        ? `
**ESTATÍSTICAS DO PROJETO SELECIONADO: ${globalStats.selectedProjectStats.name}**
- Total de documentos deste projeto: ${globalStats.selectedProjectStats.documentCount}
- Total de palavras: ${globalStats.selectedProjectStats.wordCount?.toLocaleString() || 'N/A'}
- Cliente: ${globalStats.selectedProjectStats.client || 'N/A'}
- Tipos de documento: ${globalStats.selectedProjectStats.documentTypes?.join(', ') || 'N/A'}

`
        : '';
      
      globalStatsSection = `
## ESTATÍSTICAS DA BASE DE CONHECIMENTO

${projectStatsInfo}**ESTATÍSTICAS GLOBAIS:**
- **Total de documentos na base:** ${globalStats.totalDocuments || 'desconhecido'}
- **Clientes únicos identificados:** ${globalStats.uniqueClients?.length || 0}
  ${globalStats.uniqueClients?.length > 0 ? `  - Lista: ${globalStats.uniqueClients.slice(0, 30).join(', ')}${globalStats.uniqueClients.length > 30 ? '...' : ''}` : ''}
- **Projetos únicos identificados:** ${globalStats.uniqueProjects?.length || 0}
  ${globalStats.uniqueProjects?.length > 0 ? `  - Lista: ${globalStats.uniqueProjects.slice(0, 30).join(', ')}${globalStats.uniqueProjects.length > 30 ? '...' : ''}` : ''}

---
`;
    }

    if (documents && documents.length > 0) {
      // Contexto organizado por documento (aumentado para 25 documentos)
      structuredContext = documents.slice(0, 25).map((doc: any, idx: number) => {
        const docInfo = doc.document || {};
        const chunks = doc.chunks || [];
        
        const header = `### Documento ${idx + 1}: ${docInfo.file_name || 'Unknown'}
- **Tipo:** ${docInfo.tipo_documento || 'Geral'}
- **Cliente:** ${docInfo.cliente_guess || 'Não identificado'}
- **Projeto:** ${docInfo.projeto_guess || 'Não identificado'}
- **Caminho:** ${docInfo.path_full || 'N/A'}
${docInfo.tags ? `- **Tags:** ${docInfo.tags}` : ''}`;

        const content = chunks
          .sort((a: any, b: any) => (a.index || 0) - (b.index || 0))
          .slice(0, 5) // Aumentar chunks por documento
          .map((chunk: any) => chunk.text?.slice(0, 1500) || '')
          .join('\n\n');

        return `${header}\n\n**Conteúdo:**\n${content}`;
      }).join('\n\n---\n\n');
    } else if (context) {
      // Fallback para contexto simples (formato antigo)
      structuredContext = context;
    }

    // ========================================
    // Montar mensagens para o modelo
    // ========================================
    const messages: Array<{ role: string; content: string }> = [
      {
        role: 'system',
        content: `${SYSTEM_PROMPT}

${activeProjectSection}
${globalStatsSection}

## DOCUMENTOS RELEVANTES PARA ESTA CONSULTA

${activeProject ? `**Projeto Selecionado:** ${activeProject}\n\n` : ''}Foram encontrados **${resultsCount}** fragmentos relevantes em **${documents?.length || 0}** documentos${activeProject ? ` do projeto "${activeProject}"` : ''} (de um total de ${globalStats?.totalDocuments || 'N/A'} documentos na base).

${structuredContext || 'Nenhum documento encontrado para esta consulta.'}

---

${activeProject 
  ? `Responda a pergunta do usuário focando EXCLUSIVAMENTE no projeto "${activeProject}". Use as informações dos documentos acima.`
  : 'Responda a pergunta do usuário com base APENAS nas informações acima. Para perguntas de contagem, use as ESTATÍSTICAS GLOBAIS.'}`
      }
    ];

    // Adicionar histórico conversacional (últimas 6 mensagens)
    if (conversationHistory && conversationHistory.length > 0) {
      conversationHistory.slice(-6).forEach((msg: { role: string; content: string }) => {
        messages.push({
          role: msg.role === 'user' ? 'user' : 'assistant',
          content: msg.content.slice(0, 1000)
        });
      });
    }

    // Adicionar pergunta atual
    messages.push({
      role: 'user',
      content: query
    });

    // ========================================
    // Chamar OpenAI GPT-4o
    // ========================================
    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${openAIKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'gpt-4o',
        messages,
        temperature: 0.7,
        max_tokens: 3000,
      }),
    });

    if (!response.ok) {
      const errorData = await response.json();
      console.error('[bakery-chat] Erro OpenAI:', errorData);
      return new Response(
        JSON.stringify({ success: false, error: 'Falha ao gerar resposta' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const data = await response.json();
    const aiResponse = data.choices[0]?.message?.content || 'Não foi possível gerar uma resposta.';

    console.log('[bakery-chat] Resposta gerada com sucesso, tokens:', data.usage?.total_tokens);

    return new Response(
      JSON.stringify({ 
        success: true, 
        response: aiResponse,
        usage: data.usage
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );

  } catch (error) {
    console.error('[bakery-chat] Erro:', error);
    return new Response(
      JSON.stringify({ 
        success: false, 
        error: error instanceof Error ? error.message : 'Erro interno' 
      }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
