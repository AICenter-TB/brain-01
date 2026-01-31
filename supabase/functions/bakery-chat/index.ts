import "https://deno.land/x/xhr@0.1.0/mod.ts";
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.56.0';

/**
 * bakery-chat - Edge Function para gerar respostas RAG contextualizadas
 * 
 * ARQUITETURA:
 * 1. Recebe contexto estruturado dos documentos (chunks + metadados)
 * 2. Detecta intenção do usuário (busca semântica vs listagem/contagem)
 * 3. Para listagens: chama bakery-documents diretamente
 * 4. Constrói prompt otimizado com hierarquia de documentos
 * 5. Mantém histórico conversacional para follow-ups
 * 6. Gera resposta em markdown com citações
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

// Padrões para detectar intenções de listagem/contagem
const LIST_PATTERNS = [
  /^list(ar|e)?\s*(todos?\s*)?(os\s*)?(documentos?|arquivos?|docs?)/i,
  /quais\s+(são\s+)?(os\s+)?(documentos?|arquivos?)/i,
  /mostr(ar|e)\s+(todos?\s+)?(os\s+)?(documentos?|arquivos?)/i,
  /consegu?e?\s+listar/i,
];

const RECENT_PATTERNS = [
  /(mais\s+)?recente/i,
  /(último|ultima|ultimos|ultimas)/i,
  /newest|latest|most\s+recent/i,
  /adicionado\s+(por\s+)?último/i,
];

const COUNT_PATTERNS = [
  /quantos?\s+(documentos?|arquivos?|docs?)/i,
  /n[uú]mero\s+de\s+(documentos?|arquivos?)/i,
  /total\s+de\s+(documentos?|arquivos?)/i,
  /how\s+many\s+(documents?|files?)/i,
];

// Padrões para detectar intenção de LEITURA de documento específico
const READ_PATTERNS = [
  /(?:ler|leia|abrir|abra|mostrar|mostra|ver|veja|exibir|exiba|conteúdo\s+(?:do|da)|o\s+que\s+(?:diz|tem|contém))\s+(?:o\s+)?(?:documento|arquivo|doc)?\s*["""']?([^"""'\n]+)["""']?/i,
  /(?:me\s+)?(?:mostr[ae]|exib[ae]|le[ri]a?)\s+(?:o\s+)?(?:conteúdo\s+(?:do|da)\s+)?["""']?([^"""'\n]+\.(?:pdf|docx?|pptx?|xlsx?|txt|md))["""']?/i,
  /(?:qual|quais?)\s+(?:é|são)\s+(?:o\s+)?(?:conteúdo|texto)\s+(?:do|da)\s+["""']?([^"""'\n]+)["""']?/i,
  /["""']([^"""'\n]+\.(?:pdf|docx?|pptx?|xlsx?|txt|md))["""']\s*(?:\?|$)/i,
];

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

/**
 * Detecta se a query é uma solicitação de listagem de documentos
 */
function detectListIntent(query: string): boolean {
  return LIST_PATTERNS.some(pattern => pattern.test(query));
}

/**
 * Detecta se a query pede o documento mais recente
 */
function detectRecentIntent(query: string): boolean {
  return RECENT_PATTERNS.some(pattern => pattern.test(query));
}

/**
 * Detecta se a query é sobre contagem
 */
function detectCountIntent(query: string): boolean {
  return COUNT_PATTERNS.some(pattern => pattern.test(query));
}

/**
 * Detecta se a query quer LER um documento específico e extrai o nome do arquivo
 */
function detectReadIntent(query: string): { wantsRead: boolean; fileName: string | null } {
  for (const pattern of READ_PATTERNS) {
    const match = query.match(pattern);
    if (match) {
      // Extrair nome do arquivo do grupo de captura ou do match completo
      let fileName = match[1] || match[0];
      // Limpar o nome
      fileName = fileName.replace(/^(o\s+)?(documento|arquivo|doc)\s+/i, '').trim();
      fileName = fileName.replace(/^["""']|["""']$/g, '').trim();
      
      if (fileName && fileName.length > 2) {
        console.log('[bakery-chat] Documento detectado para leitura:', fileName);
        return { wantsRead: true, fileName };
      }
    }
  }
  return { wantsRead: false, fileName: null };
}

/**
 * Busca e lê o conteúdo de um documento específico
 */
async function readDocument(
  fileName: string,
  projectFilter: string | null
): Promise<any> {
  const bakeryUrl = Deno.env.get('BAKERY_SUPABASE_URL');
  const bakeryKey = Deno.env.get('BAKERY_SUPABASE_SERVICE_KEY');
  
  if (!bakeryUrl || !bakeryKey) {
    console.error('[bakery-chat] Credenciais do Bakery não configuradas');
    return null;
  }

  const bakeryClient = createClient(bakeryUrl, bakeryKey);

  try {
    console.log('[bakery-chat] Lendo documento:', fileName);
    
    // Buscar todos os chunks do documento para reconstruir o conteúdo
    let query = bakeryClient
      .from('stg_docs_embedded')
      .select('item_id, file_name, file_ext, path_full, tipo_documento, escopo, cliente_guess, projeto_guess, tags, word_count, text_chunk, chunk_index, created_at')
      .ilike('file_name', `%${fileName}%`);

    if (projectFilter) {
      query = query.ilike('projeto_guess', `%${projectFilter}%`);
    }

    const { data: chunks, error } = await query.order('chunk_index', { ascending: true });

    if (error) {
      console.error('[bakery-chat] Erro ao ler documento:', error);
      return null;
    }

    if (!chunks || chunks.length === 0) {
      return { found: false, fileName };
    }

    // Agrupar chunks por item_id
    const documentGroups: Record<string, any> = {};
    
    for (const chunk of chunks) {
      const id = chunk.item_id;
      if (!documentGroups[id]) {
        documentGroups[id] = {
          item_id: id,
          file_name: chunk.file_name,
          file_ext: chunk.file_ext,
          path_full: chunk.path_full,
          tipo_documento: chunk.tipo_documento,
          cliente_guess: chunk.cliente_guess,
          projeto_guess: chunk.projeto_guess,
          word_count: chunk.word_count,
          created_at: chunk.created_at,
          chunks: []
        };
      }
      documentGroups[id].chunks.push({
        index: chunk.chunk_index,
        text: chunk.text_chunk
      });
    }

    // Reconstruir conteúdo completo
    const documents = Object.values(documentGroups).map((doc: any) => {
      const sortedChunks = doc.chunks.sort((a: any, b: any) => (a.index || 0) - (b.index || 0));
      const fullContent = sortedChunks.map((c: any) => c.text || '').join('\n\n');
      
      return {
        ...doc,
        fullContent,
        chunkCount: sortedChunks.length,
        chunks: undefined // Remover chunks do retorno para economizar payload
      };
    });

    // Retornar o documento mais relevante (primeiro match)
    return {
      found: true,
      document: documents[0],
      alternativeCount: documents.length - 1
    };

  } catch (error) {
    console.error('[bakery-chat] Erro ao ler documento:', error);
    return null;
  }
}

/**
 * Busca documentos do projeto no banco Bakery
 */
async function fetchProjectDocuments(
  projectFilter: string | null, 
  action: 'list' | 'recent' | 'stats',
  limit: number = 50,
  page: number = 1
): Promise<any> {
  const bakeryUrl = Deno.env.get('BAKERY_SUPABASE_URL');
  const bakeryKey = Deno.env.get('BAKERY_SUPABASE_SERVICE_KEY');
  
  if (!bakeryUrl || !bakeryKey) {
    console.error('[bakery-chat] Credenciais do Bakery não configuradas');
    return null;
  }

  const bakeryClient = createClient(bakeryUrl, bakeryKey);

  try {
    if (action === 'recent') {
      console.log('[bakery-chat] Buscando documentos mais recentes...');
      
      let query = bakeryClient
        .from('stg_docs_embedded')
        .select('item_id, file_name, file_ext, path_full, tipo_documento, cliente_guess, projeto_guess, word_count, created_at, updated_at')
        .order('created_at', { ascending: false });

      if (projectFilter) {
        query = query.ilike('projeto_guess', `%${projectFilter}%`);
      }

      const { data: docs, error } = await query.limit(limit);

      if (error) {
        console.error('[bakery-chat] Erro ao buscar recentes:', error);
        return null;
      }

      return { documents: docs || [], action: 'recent' };
    }

    if (action === 'stats') {
      console.log('[bakery-chat] Calculando estatísticas...');
      
      let query = bakeryClient
        .from('stg_docs_embedded')
        .select('tipo_documento, word_count, created_at');

      if (projectFilter) {
        query = query.ilike('projeto_guess', `%${projectFilter}%`);
      }

      const { data: docs, error } = await query;

      if (error) {
        console.error('[bakery-chat] Erro ao calcular stats:', error);
        return null;
      }

      const totalDocs = docs?.length || 0;
      const totalWords = docs?.reduce((sum, d) => sum + (d.word_count || 0), 0) || 0;
      
      const typeDistribution: Record<string, number> = {};
      docs?.forEach(doc => {
        const tipo = doc.tipo_documento || 'outros';
        typeDistribution[tipo] = (typeDistribution[tipo] || 0) + 1;
      });

      const sortedByDate = [...(docs || [])].sort((a, b) => 
        new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
      );

      return { 
        stats: {
          totalDocuments: totalDocs,
          totalWords,
          typeDistribution,
          oldestDocument: sortedByDate[0]?.created_at || null,
          newestDocument: sortedByDate[sortedByDate.length - 1]?.created_at || null,
        },
        action: 'stats' 
      };
    }

    // action === 'list'
    console.log('[bakery-chat] Listando documentos...');
    
    const pageSize = limit;
    const offset = (page - 1) * pageSize;
    
    // Contar total
    let countQuery = bakeryClient
      .from('stg_docs_embedded')
      .select('*', { count: 'exact', head: true });

    if (projectFilter) {
      countQuery = countQuery.ilike('projeto_guess', `%${projectFilter}%`);
    }

    const { count: totalCount } = await countQuery;

    // Buscar documentos
    let listQuery = bakeryClient
      .from('stg_docs_embedded')
      .select('item_id, file_name, file_ext, path_full, tipo_documento, cliente_guess, projeto_guess, word_count, created_at')
      .order('created_at', { ascending: false });

    if (projectFilter) {
      listQuery = listQuery.ilike('projeto_guess', `%${projectFilter}%`);
    }

    const { data: documents, error: listError } = await listQuery.range(offset, offset + pageSize - 1);

    if (listError) {
      console.error('[bakery-chat] Erro ao listar:', listError);
      return null;
    }

    return {
      documents: documents || [],
      totalCount: totalCount || 0,
      page,
      pageSize,
      totalPages: Math.ceil((totalCount || 0) / pageSize),
      action: 'list'
    };

  } catch (error) {
    console.error('[bakery-chat] Erro ao buscar documentos:', error);
    return null;
  }
}

/**
 * Formata lista de documentos como markdown
 */
function formatDocumentsList(data: any, projectName: string | null): string {
  if (!data || !data.documents || data.documents.length === 0) {
    return projectName 
      ? `Não encontrei documentos no projeto "${projectName}".`
      : 'Não encontrei documentos na base de conhecimento.';
  }

  const { documents, totalCount, page, totalPages, action } = data;

  let response = '';

  if (action === 'recent') {
    response = projectName 
      ? `## Documentos Mais Recentes do Projeto "${projectName}"\n\n`
      : '## Documentos Mais Recentes da Base\n\n';
    
    response += `Aqui estão os **${documents.length}** documentos mais recentes:\n\n`;
  } else {
    response = projectName 
      ? `## Documentos do Projeto "${projectName}"\n\n`
      : '## Documentos da Base de Conhecimento\n\n';
    
    if (totalCount) {
      response += `Total: **${totalCount}** documentos`;
      if (totalPages > 1) {
        response += ` (página ${page} de ${totalPages})`;
      }
      response += '\n\n';
    }
  }

  // Listar documentos
  documents.forEach((doc: any, idx: number) => {
    const date = doc.created_at 
      ? new Date(doc.created_at).toLocaleDateString('pt-BR') 
      : 'Data desconhecida';
    
    response += `${idx + 1}. **${doc.file_name || 'Sem nome'}**\n`;
    response += `   - Tipo: ${doc.tipo_documento || 'Geral'}\n`;
    if (doc.cliente_guess && !projectName) {
      response += `   - Cliente: ${doc.cliente_guess}\n`;
    }
    response += `   - Palavras: ${(doc.word_count || 0).toLocaleString()}\n`;
    response += `   - Data: ${date}\n`;
    response += '\n';
  });

  if (totalPages > 1 && page < totalPages) {
    response += `\n---\n*Para ver mais documentos, peça a próxima página.*`;
  }

  return response;
}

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
      activeProject = null  // Projeto ativo selecionado pelo usuário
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

    console.log('[bakery-chat] Query:', query.substring(0, 100));
    console.log('[bakery-chat] Documentos no contexto:', documents?.length || 0);
    console.log('[bakery-chat] Projeto ativo:', activeProject);

    // ========================================
    // DETECTAR INTENÇÃO ESPECIAL (lista/recente/contagem/leitura)
    // ========================================
    const wantsList = detectListIntent(query);
    const wantsRecent = detectRecentIntent(query);
    const wantsCount = detectCountIntent(query);
    const readIntent = detectReadIntent(query);

    console.log('[bakery-chat] Intenções detectadas:', { wantsList, wantsRecent, wantsCount, wantsRead: readIntent.wantsRead, fileName: readIntent.fileName });

    // ========================================
    // LEITURA DE DOCUMENTO ESPECÍFICO
    // ========================================
    if (readIntent.wantsRead && readIntent.fileName) {
      console.log('[bakery-chat] Tentando ler documento:', readIntent.fileName);
      
      const docData = await readDocument(readIntent.fileName, activeProject);
      
      if (docData?.found && docData.document) {
        const doc = docData.document;
        const date = doc.created_at 
          ? new Date(doc.created_at).toLocaleDateString('pt-BR') 
          : 'Data desconhecida';

        let response = `## 📄 ${doc.file_name}\n\n`;
        response += `**Informações do Documento:**\n`;
        response += `- **Tipo:** ${doc.tipo_documento || 'Geral'}\n`;
        response += `- **Cliente:** ${doc.cliente_guess || 'N/A'}\n`;
        response += `- **Projeto:** ${doc.projeto_guess || 'N/A'}\n`;
        response += `- **Palavras:** ${(doc.word_count || 0).toLocaleString()}\n`;
        response += `- **Data:** ${date}\n`;
        response += `- **Caminho:** ${doc.path_full || 'N/A'}\n\n`;
        response += `---\n\n`;
        response += `### Conteúdo do Documento\n\n`;
        
        // Limitar conteúdo para não estourar o response
        const content = doc.fullContent || '';
        const maxChars = 15000;
        if (content.length > maxChars) {
          response += content.slice(0, maxChars);
          response += `\n\n---\n*[Documento truncado - mostrando ${maxChars.toLocaleString()} de ${content.length.toLocaleString()} caracteres]*`;
        } else {
          response += content;
        }

        if (docData.alternativeCount > 0) {
          response += `\n\n---\n*Encontrados ${docData.alternativeCount + 1} documentos com nome similar. Mostrando o mais recente.*`;
        }

        return new Response(
          JSON.stringify({ 
            success: true, 
            response,
            documentData: doc,
            intent: 'read'
          }),
          { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      } else {
        // Documento não encontrado
        const response = `Não consegui encontrar o documento **"${readIntent.fileName}"**${activeProject ? ` no projeto "${activeProject}"` : ''}.\n\nVerifique se o nome está correto ou tente buscar por palavras-chave do documento.`;
        
        return new Response(
          JSON.stringify({ 
            success: true, 
            response,
            intent: 'read',
            documentFound: false
          }),
          { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }
    }

    // Se o usuário quer listar ou ver recentes, buscar diretamente do banco
    if (wantsList || wantsRecent) {
      const action = wantsRecent ? 'recent' : 'list';
      const limit = wantsRecent ? 10 : 50;
      
      const docData = await fetchProjectDocuments(activeProject, action, limit);
      
      if (docData) {
        const formattedResponse = formatDocumentsList(docData, activeProject);
        
        return new Response(
          JSON.stringify({
            response: formattedResponse,
            documentData: docData,
            intent: action
          }),
          { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }
      // Se falhar, continua com fluxo normal
    }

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

## IMPORTANTE - CAPACIDADES ESPECIAIS

Se o usuário pedir para:
- **Listar documentos**: Informe que você pode listar os documentos se ele pedir novamente de forma clara (ex: "listar todos os documentos", "mostrar lista de arquivos")
- **Documento mais recente**: Informe que você pode buscar o documento mais recente (ex: "qual é o documento mais recente?")
- **Contagem total**: Use as ESTATÍSTICAS GLOBAIS acima para informar a contagem correta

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
