import "https://deno.land/x/xhr@0.1.0/mod.ts";
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.39.3';

/**
 * bakery-chat - Orquestrador inteligente para busca na base de conhecimento Bakery
 * 
 * FLUXO CONVERSACIONAL GUIADO:
 * 1. Usuário pergunta sobre documentos de um projeto
 * 2. Sistema pergunta: nome do documento, referências de data, ou tipo
 * 3. Sistema busca e retorna resultados filtrados
 * 4. Se muitos resultados, oferece refinamento
 * 
 * DETECÇÃO DE INTENÇÃO:
 * - Busca por nome de arquivo
 * - Busca por período/data
 * - Listagem geral de documentos
 * - Busca semântica por conteúdo
 */

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-opaque-token, x-csrf-token',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
  'X-Frame-Options': 'DENY',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
};

// Padrões para detectar intenção de listar TODOS os documentos (nomes completos)
const LIST_ALL_NAMES_PATTERNS = [
  /(?:trazer?|mostrar?|listar?|exibir?)\s+(?:pra\s+mim\s+)?(?:o\s+)?nome\s+(?:de\s+)?(?:todos?|os\s+\d+)/i,
  /(?:trazer?|mostrar?|listar?|exibir?)\s+(?:pra\s+mim\s+)?(?:os\s+)?\d+\s+nomes?/i,
  /\b(?:os\s+)?\d+\s+nomes?\b/i,
  /(?:todos?\s+)?(?:os\s+)?nomes?\s+(?:dos?\s+)?(?:\d+\s+)?(?:documentos?|arquivos?)/i,
  /(?:nome\s+de\s+)?todos?\s+(?:os\s+)?(?:\d+\s+)?(?:documentos?|arquivos?)/i,
  /lista(?:r)?\s+(?:todos?\s+)?(?:os\s+)?(?:\d+\s+)?nomes?/i,
  /(?:cada|todo)\s+(?:um\s+)?(?:dos?\s+)?(?:documento|arquivo)/i,
  /os\s+\d+\s+nomes?\s+(?:dos?\s+)?(?:documentos?|arquivos?)/i,
  /nomes?\s+dos?\s+\d+\s+(?:documentos?|arquivos?)/i,
  /\bnomes?\s+dos?\s+\d+\b/i,
  /trazer?\s+(?:pra\s+mim\s+)?(?:os\s+)?\d+\s+(?:documentos?|arquivos?)/i,
];

// Padrões para detectar intenção de listar documentos
const LIST_DOCUMENTS_PATTERNS = [
  /(?:list(?:ar?|e)?|mostr(?:ar?|e)?|exib(?:ir|a)?|ver)\s+(?:os\s+)?(?:todos\s+)?(?:os\s+)?(?:documentos?|arquivos?|docs?)/i,
  /(?:quais|quantos)\s+(?:são\s+)?(?:os\s+)?(?:documentos?|arquivos?)/i,
  /(?:documentos?|arquivos?)\s+(?:disponíveis|existentes|cadastrados)/i,
  /(?:todos?\s+)?(?:os\s+)?(?:documentos?|arquivos?)\s+(?:do|da|de)\s+/i,
];

// Padrões para detectar busca por nome de arquivo
const FILE_NAME_PATTERNS = [
  /(?:arquivo|documento|doc)\s+(?:chamado|com\s+nome|denominado)\s+["']?([^"'\n]+)["']?/i,
  /(?:buscar?|encontrar?|procurar?|achar?)\s+["']?([^"'\n]{3,})["']?/i,
  /["']([^"'\n]{3,})["']/i, // Qualquer coisa entre aspas
];

// Padrões para detectar referências de data
const DATE_REFERENCE_PATTERNS = [
  /(?:de|em|do|da)\s+(\d{4})/i, // ano específico
  /(?:de|em)\s+(janeiro|fevereiro|março|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)/i,
  /(?:últimos?|recentes?)\s+(\d+)\s+(?:dias?|meses?|semanas?)/i,
  /(?:este|esse|neste|nesse)\s+(?:mês|ano)/i,
  /(?:mês|ano)\s+(?:passado|anterior)/i,
  /(ontem|hoje|semana\s+passada)/i,
];

// Padrões para detectar tipo de documento
const DOC_TYPE_PATTERNS = [
  /(?:tipo|categoria)\s+(?:de\s+)?(?:documento)?\s*[=:]?\s*["']?(\w+)["']?/i,
  /(?:documentos?|arquivos?)\s+(?:do\s+tipo|de\s+tipo|tipo)\s+["']?(\w+)["']?/i,
  /(?:relatórios?|propostas?|contratos?|atas?|briefings?|apresentações?)/i,
];

// Padrões para escolha de período (resposta do usuário)
const PERIOD_CHOICE_PATTERNS = [
  /^(?:opção\s+)?(\d)$/i,
  /(?:últimos?|last)\s*(\d+)\s*dias?/i,
  /(?:últimos?|last)\s*(\d+)\s*(?:meses?|months?)/i,
  /(?:ano\s+)?(\d{4})/i,
  /todos?\s+(?:os\s+)?(?:documentos?)?/i,
];

// Padrões para detectar busca por documentos recentes
const RECENT_PATTERNS = [
  /(?:mais\s+)?recentes?/i,
  /(?:último|ultima|últimos|ultimas)\s+(?:documento|arquivo)/i,
  /(?:adicionado|criado|atualizado)\s+(?:recentemente|por\s+último)/i,
  /(?:documento|arquivo)\s+mais\s+novo/i,
];

// Padrões para detectar intenção de contagem
const COUNT_PATTERNS = [
  /(?:quantos?|quantas?)\s+(?:documentos?|arquivos?)/i,
  /(?:total\s+de|número\s+de)\s+(?:documentos?|arquivos?)/i,
  /(?:contagem|contar)\s+(?:de\s+)?(?:documentos?|arquivos?)/i,
];

// Padrões para detectar intenção de leitura de documento específico
const READ_PATTERNS = [
  /(?:ler|abrir|mostrar|exibir)\s+(?:o\s+)?(?:documento|arquivo)\s+["']?([^"'\n]+)["']?/i,
  /(?:conteúdo|texto)\s+(?:do|da)\s+["']?([^"'\n]+)["']?/i,
  /(?:o\s+que\s+(?:diz|fala|contém))\s+(?:o\s+)?["']?([^"'\n]+)["']?/i,
  // Pedidos de resumo costumam vir com metadados colados ("Tipo", "Caminho")
  /(?:resum(?:a|e)|faça\s+um\s+resumo|fazer\s+um\s+resumo)\s*(?:desse|deste|dessa|disto|disso|aqui|:)?\s*([^\n]{3,})/i,
];

// Padrões para detectar intenção explícita de resumo
const SUMMARY_PATTERNS = [
  /\bresum(?:a|e)\b/i,
  /\bf(a|á)ça\s+um\s+resumo\b/i,
  /\bfazer\s+um\s+resumo\b/i,
  /\bsumariz(?:e|ar)\b/i,
];

function detectSummaryIntent(query: string): boolean {
  return SUMMARY_PATTERNS.some((p) => p.test(query));
}

/**
 * Extrai um nome de arquivo a partir de mensagens "ricas" (com Tipo/Caminho/backticks).
 * Ex.: "resuma esse: appjsuto - DRE jul21.pdf - Tipo: relatório - Caminho: `/.../appjsuto - DRE jul21.pdf.pdf`"
 */
function extractFileNameFromRichQuery(query: string): string | null {
  const raw = String(query || '').trim();
  if (!raw) return null;

  // 1) Se houver Caminho: `...`, pegar o basename
  const pathMatch = raw.match(/caminho\s*:\s*`([^`]+)`/i);
  if (pathMatch?.[1]) {
    const path = pathMatch[1].trim();
    const parts = path.split('/').filter(Boolean);
    const base = (parts[parts.length - 1] || '').trim();
    const cleaned = base.replace(/\.(pdf|docx|pptx|xlsx)\.(pdf|docx|pptx|xlsx)$/i, '.$1'); // remover duplicidade ".pdf.pdf"
    return cleaned || null;
  }

  // 2) Se estiver em uma lista enumerada "30. Nome - Tipo: ...", extrair o nome
  const listItemMatch = raw.match(/\b\d+\.\s*([^\n]+?)(?:\s*-\s*Tipo\s*:|$)/i);
  if (listItemMatch?.[1]) {
    const candidate = listItemMatch[1].trim();
    return candidate || null;
  }

  // 3) Se houver "- Tipo:" na mesma linha, pegar o que vem antes
  const beforeType = raw.split(/\s*-\s*Tipo\s*:/i)[0]?.trim();
  if (beforeType && beforeType.length >= 3) {
    // remover prefixos comuns
    const cleaned = beforeType
      .replace(/^(?:resum(?:a|e)|faça\s+um\s+resumo|fazer\s+um\s+resumo)\s*(?:desse|deste|dessa|disto|disso|aqui|:)?\s*/i, '')
      .trim();
    return cleaned || null;
  }

  return null;
}

async function summarizeDocumentWithOpenAI(params: {
  openAIKey: string;
  fileName: string;
  content: string;
  language: 'pt-BR' | 'en-US';
}): Promise<string> {
  const { openAIKey, fileName, content, language } = params;

  const safeContent = (content || '').slice(0, 30000); // proteger payload
  const promptLanguage = language === 'pt-BR' ? 'Português (Brasil)' : 'English';

  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${openAIKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: 'gpt-4o-mini',
      temperature: 0.2,
      messages: [
        {
          role: 'system',
          content:
            `You are a precise assistant. Summarize the provided document content. ` +
            `Answer in ${promptLanguage}. ` +
            `Do not invent facts. If the content is incomplete/truncated, say so clearly. ` +
            `Format:
1) Executive summary (3-6 bullets)
2) Key numbers & dates (bullets, only if present)
3) Risks / Open questions (bullets)
4) Suggested next steps (bullets)`
        },
        {
          role: 'user',
          content: `Document: ${fileName}\n\nContent:\n${safeContent}`,
        },
      ],
    }),
  });

  if (!res.ok) {
    const err = await res.text().catch(() => '');
    console.error('[bakery-chat] Erro OpenAI (summary):', res.status, err?.slice(0, 500));
    throw new Error('Falha ao gerar resumo com OpenAI');
  }

  const json = await res.json();
  const text = json?.choices?.[0]?.message?.content;
  if (!text || typeof text !== 'string') {
    throw new Error('Resposta inválida da OpenAI (summary)');
  }

  return text.trim();
}

// Padrões para navegação por data
const DATE_NAVIGATION_PATTERNS = [
  /(?:documentos?|arquivos?)\s+(?:de|em|do)\s+(\d{4})/i,
  /(?:ano\s+de?\s*)?(\d{4})/i,
  /(?:por|filtrar\s+por)\s+(?:data|ano|período)/i,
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
 * Detecta se a query quer TODOS os nomes de documentos listados
 */
function detectListAllNamesIntent(query: string): boolean {
  return LIST_ALL_NAMES_PATTERNS.some(pattern => pattern.test(query));
}

/**
 * Extrai número da página do texto (ex: "página 2", "page 3")
 */
function extractPageNumber(query: string): number | null {
  const match = query.match(/\b(?:p[aá]gina|page)\s*(\d{1,4})\b/i);
  if (!match?.[1]) return null;
  const page = Number(match[1]);
  if (!Number.isFinite(page) || page < 1) return null;
  return page;
}

/**
 * PostgREST tem limite padrão de 1000 linhas por request.
 * Para garantir listagens completas (ex.: view pode ter várias linhas por documento), paginamos.
 */
async function fetchAllRowsPaginated(
  queryBuilder: any,
  pageSize: number = 1000,
  maxPages: number = 50
): Promise<any[]> {
  const rows: any[] = [];

  for (let page = 0; page < maxPages; page++) {
    const from = page * pageSize;
    const to = from + pageSize - 1;
    const { data, error } = await queryBuilder.range(from, to);

    if (error) {
      throw error;
    }

    const batch = data || [];
    rows.push(...batch);

    if (batch.length < pageSize) {
      break;
    }
  }

  return rows;
}

/**
 * Detecta se a query é uma solicitação de listagem de documentos
 */
function detectListIntent(query: string): boolean {
  return LIST_DOCUMENTS_PATTERNS.some(pattern => pattern.test(query));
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
 * Detecta se a query quer navegar por período de data
 */
function detectDateNavigationIntent(query: string): { wantsDateNav: boolean; year?: number } {
  for (const pattern of DATE_NAVIGATION_PATTERNS) {
    const match = query.match(pattern);
    if (match) {
      const year = match[1] ? parseInt(match[1]) : undefined;
      if (year && year >= 2000 && year <= 2030) {
        return { wantsDateNav: true, year };
      }
      return { wantsDateNav: true };
    }
  }
  return { wantsDateNav: false };
}

/**
 * Detecta se o usuário está respondendo a um fluxo guiado com escolha de período
 */
function detectPeriodChoice(query: string): { isPeriodChoice: boolean; period?: string; year?: number } {
  const normalizedQuery = query.toLowerCase().trim();
  
  // Opção numérica (1, 2, 3, 4)
  const optionMatch = normalizedQuery.match(/^(?:opção\s+)?([1-4])$/);
  if (optionMatch) {
    const option = parseInt(optionMatch[1]);
    const periods = ['last_30', 'last_90', 'last_180', 'last_365'];
    return { isPeriodChoice: true, period: periods[option - 1] };
  }
  
  // "Últimos X dias"
  const daysMatch = normalizedQuery.match(/(?:últimos?|last)\s*(\d+)\s*dias?/);
  if (daysMatch) {
    const days = parseInt(daysMatch[1]);
    if (days <= 30) return { isPeriodChoice: true, period: 'last_30' };
    if (days <= 90) return { isPeriodChoice: true, period: 'last_90' };
    if (days <= 180) return { isPeriodChoice: true, period: 'last_180' };
    return { isPeriodChoice: true, period: 'last_365' };
  }
  
  // "Ano XXXX"
  const yearMatch = normalizedQuery.match(/(?:ano\s+)?(\d{4})/);
  if (yearMatch) {
    const year = parseInt(yearMatch[1]);
    if (year >= 2000 && year <= 2030) {
      return { isPeriodChoice: true, period: 'year', year };
    }
  }
  
  // "Todos" / "Listar todos"
  if (/todos?\s*(?:os\s+)?(?:documentos?)?/i.test(normalizedQuery)) {
    return { isPeriodChoice: true, period: 'all' };
  }
  
  return { isPeriodChoice: false };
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
    
    // PASSO 1: Buscar METADADOS na tabela stg_docs_embedded
    // Esta tabela NÃO tem text_chunk ou chunk_index
    let docQuery = bakeryClient
      .from('stg_docs_embedded')
      .select('item_id, file_name, file_ext, path_full, tipo_documento, escopo, cliente_guess, projeto_guess, tags, word_count, created_at')
      .ilike('file_name', `%${fileName}%`);

    if (projectFilter) {
      docQuery = docQuery.ilike('projeto_guess', `%${projectFilter}%`);
    }

    const { data: docs, error: docError } = await docQuery.limit(5);

    if (docError) {
      console.error('[bakery-chat] Erro ao buscar metadados:', docError);
      return null;
    }

    if (!docs || docs.length === 0) {
      console.log('[bakery-chat] Documento não encontrado:', fileName);
      return { found: false, fileName };
    }

    console.log('[bakery-chat] Documento encontrado, buscando chunks...');
    
    // Pegar o primeiro documento (mais relevante)
    const targetDoc = docs[0];
    const targetItemId = targetDoc.item_id;

    // PASSO 2: Buscar CHUNKS na tabela stg_chunks_embedded usando item_id
    // Esta tabela TEM text_chunk, chunk_index, content, clean_text
    const { data: chunks, error: chunksError } = await bakeryClient
      .from('stg_chunks_embedded')
      .select('chunk_index, text_chunk, clean_text, content, word_count')
      .eq('item_id', targetItemId)
      .order('chunk_index', { ascending: true });

    if (chunksError) {
      console.error('[bakery-chat] Erro ao buscar chunks:', chunksError);
      // Fallback: retornar apenas metadados sem conteúdo
      return {
        found: true,
        document: {
          ...targetDoc,
          fullContent: null,
          chunkCount: 0,
          contentNote: 'Chunks não disponíveis'
        },
        alternativeCount: docs.length - 1
      };
    }

    // PASSO 3: Reconstruir conteúdo completo juntando chunks
    const reconstructedContent = (chunks || [])
      .map(c => c.text_chunk || c.clean_text || c.content || '')
      .join('\n\n');

    const totalChunkWords = (chunks || []).reduce((sum, c) => sum + (c.word_count || 0), 0);

    console.log('[bakery-chat] Documento reconstruído:', {
      file_name: targetDoc.file_name,
      chunksCount: chunks?.length || 0,
      reconstructedLength: reconstructedContent.length,
      totalChunkWords
    });

    return {
      found: true,
      document: {
        item_id: targetDoc.item_id,
        file_name: targetDoc.file_name,
        file_ext: targetDoc.file_ext,
        path_full: targetDoc.path_full,
        tipo_documento: targetDoc.tipo_documento,
        escopo: targetDoc.escopo,
        cliente_guess: targetDoc.cliente_guess,
        projeto_guess: targetDoc.projeto_guess,
        tags: targetDoc.tags,
        word_count: targetDoc.word_count,
        created_at: targetDoc.created_at,
        fullContent: reconstructedContent,
        chunkCount: chunks?.length || 0,
        reconstructedWordCount: totalChunkWords
      },
      alternativeCount: docs.length - 1
    };

  } catch (error) {
    console.error('[bakery-chat] Erro ao ler documento:', error);
    return null;
  }
}

/**
 * Busca períodos de data disponíveis para o projeto
 */
async function fetchDateRanges(projectFilter: string | null): Promise<any> {
  const bakeryUrl = Deno.env.get('BAKERY_SUPABASE_URL');
  const bakeryKey = Deno.env.get('BAKERY_SUPABASE_SERVICE_KEY');
  
  if (!bakeryUrl || !bakeryKey) {
    console.error('[bakery-chat] Credenciais do Bakery não configuradas');
    return null;
  }

  const bakeryClient = createClient(bakeryUrl, bakeryKey);

  try {
    let query = bakeryClient
      .from('stg_docs_embedded')
      .select('created_at');

    if (projectFilter) {
      query = query.ilike('projeto_guess', `%${projectFilter}%`);
    }

    const { data: docs, error } = await query;

    if (error) {
      console.error('[bakery-chat] Erro ao calcular períodos:', error);
      return null;
    }

    const now = new Date();
    const totalDocs = docs?.length || 0;

    // Calcular quantos docs em cada período
    const periods = {
      last_30: 0,
      last_90: 0,
      last_180: 0,
      last_365: 0
    };

    // Agrupar por ano
    const years: Record<number, number> = {};

    docs?.forEach(doc => {
      const docDate = new Date(doc.created_at);
      const diffDays = Math.floor((now.getTime() - docDate.getTime()) / (1000 * 60 * 60 * 24));
      const docYear = docDate.getFullYear();
      
      if (diffDays <= 30) periods.last_30++;
      if (diffDays <= 90) periods.last_90++;
      if (diffDays <= 180) periods.last_180++;
      if (diffDays <= 365) periods.last_365++;
      
      years[docYear] = (years[docYear] || 0) + 1;
    });

    // Ordenar anos do mais recente para o mais antigo
    const sortedYears = Object.entries(years)
      .sort((a, b) => Number(b[0]) - Number(a[0]))
      .map(([year, count]) => ({ year: Number(year), count }));

    return {
      totalDocuments: totalDocs,
      periods: [
        { label: 'Últimos 30 dias', value: 'last_30', count: periods.last_30 },
        { label: 'Últimos 90 dias', value: 'last_90', count: periods.last_90 },
        { label: 'Últimos 6 meses', value: 'last_180', count: periods.last_180 },
        { label: 'Último ano', value: 'last_365', count: periods.last_365 },
      ],
      years: sortedYears
    };
  } catch (error) {
    console.error('[bakery-chat] Erro ao buscar períodos:', error);
    return null;
  }
}

/**
 * Busca documentos por período de data
 */
async function fetchDocumentsByDate(
  projectFilter: string | null,
  dateRange: string,
  year?: number,
  page: number = 1,
  pageSize: number = 20
): Promise<any> {
  const bakeryUrl = Deno.env.get('BAKERY_SUPABASE_URL');
  const bakeryKey = Deno.env.get('BAKERY_SUPABASE_SERVICE_KEY');
  
  if (!bakeryUrl || !bakeryKey) {
    console.error('[bakery-chat] Credenciais do Bakery não configuradas');
    return null;
  }

  const bakeryClient = createClient(bakeryUrl, bakeryKey);

  try {
    let query = bakeryClient
      .from('stg_docs_embedded')
      .select('item_id, file_name, file_ext, path_full, tipo_documento, cliente_guess, projeto_guess, word_count, created_at')
      .order('created_at', { ascending: false });

    if (projectFilter) {
      query = query.ilike('projeto_guess', `%${projectFilter}%`);
    }

    // Aplicar filtro de data
    const now = new Date();
    let dateFilterLabel = 'Todos os documentos';

    if (dateRange === 'last_30') {
      const cutoff = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
      query = query.gte('created_at', cutoff.toISOString());
      dateFilterLabel = 'Últimos 30 dias';
    } else if (dateRange === 'last_90') {
      const cutoff = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);
      query = query.gte('created_at', cutoff.toISOString());
      dateFilterLabel = 'Últimos 90 dias';
    } else if (dateRange === 'last_180') {
      const cutoff = new Date(now.getTime() - 180 * 24 * 60 * 60 * 1000);
      query = query.gte('created_at', cutoff.toISOString());
      dateFilterLabel = 'Últimos 6 meses';
    } else if (dateRange === 'last_365') {
      const cutoff = new Date(now.getTime() - 365 * 24 * 60 * 60 * 1000);
      query = query.gte('created_at', cutoff.toISOString());
      dateFilterLabel = 'Último ano';
    } else if (dateRange === 'year' && year) {
      const startOfYear = new Date(year, 0, 1);
      const endOfYear = new Date(year, 11, 31, 23, 59, 59);
      query = query.gte('created_at', startOfYear.toISOString()).lte('created_at', endOfYear.toISOString());
      dateFilterLabel = `Ano ${year}`;
    }

    // Paginação
    const offset = (page - 1) * pageSize;
    query = query.range(offset, offset + pageSize - 1);

    const { data: docs, error } = await query;

    if (error) {
      console.error('[bakery-chat] Erro ao buscar por data:', error);
      return null;
    }

    return {
      documents: docs || [],
      dateFilterLabel,
      page,
      pageSize
    };
  } catch (error) {
    console.error('[bakery-chat] Erro ao buscar documentos por data:', error);
    return null;
  }
}

/**
 * Busca TODOS os nomes de documentos usando a view vw_project_documents
 * Retorna lista completa de nomes agrupados (sem duplicatas de chunks)
 */
async function fetchAllDocumentNames(
  projectFilter: string | null,
  page: number = 1,
  pageSize: number = 200
): Promise<any> {
  const bakeryUrl = Deno.env.get('BAKERY_SUPABASE_URL');
  const bakeryKey = Deno.env.get('BAKERY_SUPABASE_SERVICE_KEY');
  
  if (!bakeryUrl || !bakeryKey) {
    console.error('[bakery-chat] Credenciais do Bakery não configuradas');
    return null;
  }

  const bakeryClient = createClient(bakeryUrl, bakeryKey);

  try {
    console.log('[bakery-chat] Buscando TODOS os nomes de documentos via view...');
    
    // Usar a view que já agrupa documentos únicos
    let query = bakeryClient
      .from('vw_project_documents')
      .select('item_id, file_name, tipo_documento, projeto, cliente, word_count, data_formatada, ano, mes, created_at')
      .order('created_at', { ascending: false });

    if (projectFilter) {
      query = query.ilike('projeto', `%${projectFilter}%`);
    }

    // PostgREST limita a 1000 linhas por request; buscar em páginas.
    let docs: any[] = [];
    try {
      docs = await fetchAllRowsPaginated(query, 1000, 100);
    } catch (e) {
      console.error('[bakery-chat] Erro ao buscar nomes via view (paginado):', e);
      return await fetchAllDocumentNamesFallback(projectFilter, bakeryClient, page, pageSize);
    }

    // Agrupar por item_id para garantir unicidade (view pode ter linhas por chunk)
    const uniqueDocs = new Map();
    docs?.forEach(doc => {
      if (!uniqueDocs.has(doc.item_id)) {
        uniqueDocs.set(doc.item_id, doc);
      }
    });

    const uniqueList = Array.from(uniqueDocs.values());
    
    console.log('[bakery-chat] Nomes únicos encontrados:', uniqueList.length);

    const safePageSize = Math.min(Math.max(pageSize, 10), 500);
    const totalPages = Math.max(1, Math.ceil(uniqueList.length / safePageSize));
    const safePage = Math.min(Math.max(page, 1), totalPages);
    const start = (safePage - 1) * safePageSize;
    const end = start + safePageSize;
    const pagedDocs = uniqueList.slice(start, end);

    return {
      documents: pagedDocs,
      totalCount: uniqueList.length,
      page: safePage,
      pageSize: safePageSize,
      totalPages,
      action: 'list_all_names'
    };
  } catch (error) {
    console.error('[bakery-chat] Erro ao buscar nomes:', error);
    return null;
  }
}

/**
 * Fallback caso a view não exista - busca da tabela original
 */
async function fetchAllDocumentNamesFallback(
  projectFilter: string | null,
  bakeryClient: any,
  page: number = 1,
  pageSize: number = 200
): Promise<any> {
  console.log('[bakery-chat] Usando fallback para buscar nomes...');
  
  let query = bakeryClient
    .from('stg_docs_embedded')
    .select('item_id, file_name, tipo_documento, projeto_guess, cliente_guess, word_count, created_at')
    .order('created_at', { ascending: false });

  if (projectFilter) {
    query = query.ilike('projeto_guess', `%${projectFilter}%`);
  }

  // Também paginar no fallback para evitar limite de 1000 linhas (stg_docs_embedded tem múltiplos chunks).
  let docs: any[] = [];
  try {
    docs = await fetchAllRowsPaginated(query, 1000, 200);
  } catch (e) {
    console.error('[bakery-chat] Erro no fallback (paginado):', e);
    return null;
  }

  // Agrupar por item_id
  const uniqueDocs = new Map();
  docs?.forEach(doc => {
    if (!uniqueDocs.has(doc.item_id)) {
      uniqueDocs.set(doc.item_id, {
        item_id: doc.item_id,
        file_name: doc.file_name,
        tipo_documento: doc.tipo_documento,
        projeto: doc.projeto_guess,
        cliente: doc.cliente_guess,
        word_count: doc.word_count,
        data_formatada: doc.created_at ? new Date(doc.created_at).toLocaleDateString('pt-BR') : 'N/A'
      });
    }
  });

  const uniqueList = Array.from(uniqueDocs.values());

  const safePageSize = Math.min(Math.max(pageSize, 10), 500);
  const totalPages = Math.max(1, Math.ceil(uniqueList.length / safePageSize));
  const safePage = Math.min(Math.max(page, 1), totalPages);
  const start = (safePage - 1) * safePageSize;
  const end = start + safePageSize;
  const pagedDocs = uniqueList.slice(start, end);

  return {
    documents: pagedDocs,
    totalCount: uniqueList.length,
    page: safePage,
    pageSize: safePageSize,
    totalPages,
    action: 'list_all_names'
  };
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

  const { documents, totalCount, page, totalPages, action, dateFilterLabel } = data;

  let response = '';

  // Formato especial para lista completa de nomes
  if (action === 'list_all_names') {
    response = projectName 
      ? `## Lista Completa de Documentos do Projeto "${projectName}"\n\n`
      : '## Lista Completa de Documentos da Base\n\n';
    
    response += `Total: **${totalCount ?? documents.length}** documentos únicos`;
    if (page && totalPages) {
      response += ` — Página **${page}** de **${totalPages}** (mostrando ${documents.length})`;
    }
    response += `\n\n`;
    
    // Agrupar por ano para melhor organização
    const byYear: Record<number, any[]> = {};
    documents.forEach((doc: any) => {
      const year = doc.ano || new Date().getFullYear();
      if (!byYear[year]) byYear[year] = [];
      byYear[year].push(doc);
    });
    
    // Ordenar anos do mais recente para o mais antigo
    const sortedYears = Object.keys(byYear).map(Number).sort((a, b) => b - a);
    
    for (const year of sortedYears) {
      const yearDocs = byYear[year];
      response += `### ${year} (${yearDocs.length} documentos)\n\n`;
      
      yearDocs.forEach((doc: any, idx: number) => {
        const date = doc.data_formatada || 'N/A';
        response += `${idx + 1}. **${doc.file_name || 'Sem nome'}** `;
        response += `— ${doc.tipo_documento || 'Geral'} `;
        response += `(${date})\n`;
      });
      response += '\n';
    }
    
    response += `---\n*Para ver o conteúdo de um documento, peça pelo nome.*`;
    if (totalPages && totalPages > 1) {
      response += `\n\n*Para continuar, peça: \"página ${Math.min((page || 1) + 1, totalPages)}\".*`;
    }
    return response;
  }

  if (action === 'recent') {
    response = projectName 
      ? `## Documentos Mais Recentes do Projeto "${projectName}"\n\n`
      : '## Documentos Mais Recentes da Base\n\n';
    
    response += `Aqui estão os **${documents.length}** documentos mais recentes:\n\n`;
  } else if (dateFilterLabel) {
    response = projectName 
      ? `## Documentos do Projeto "${projectName}" - ${dateFilterLabel}\n\n`
      : `## Documentos da Base - ${dateFilterLabel}\n\n`;
    
    response += `Encontrados **${documents.length}** documentos neste período:\n\n`;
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
    const date = doc.data_formatada || doc.created_at 
      ? (doc.data_formatada || new Date(doc.created_at).toLocaleDateString('pt-BR'))
      : 'Data desconhecida';
    
    response += `${idx + 1}. **${doc.file_name || 'Sem nome'}**\n`;
    response += `   - Tipo: ${doc.tipo_documento || 'Geral'}\n`;
    if ((doc.cliente_guess || doc.cliente) && !projectName) {
      response += `   - Cliente: ${doc.cliente_guess || doc.cliente}\n`;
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

/**
 * Gera resposta de fluxo guiado com opções de busca flexíveis
 * Não obriga data - oferece múltiplas formas de buscar
 */
function generateGuidedSearchPrompt(data: any, projectName: string | null): string {
  if (!data) {
    return 'Não foi possível obter informações sobre os documentos.';
  }

  const { totalDocuments, periods, years } = data;

  let response = projectName 
    ? `## Documentos do Projeto "${projectName}"\n\n`
    : '## Navegando pela Base de Conhecimento\n\n';

  response += `O projeto tem **${totalDocuments}** documentos. Como você prefere buscar?\n\n`;

  response += `### 🔍 Opções de Busca:\n\n`;
  response += `1. **Por nome** - Me diga o nome (ou parte do nome) do documento\n`;
  response += `   - Ex: *"briefing do projeto"*, *"proposta comercial"*, *"ata de reunião"*\n\n`;
  
  response += `2. **Por período** - Me diga uma referência de data\n`;
  response += `   - Ex: *"documentos de 2024"*, *"últimos 30 dias"*, *"março deste ano"*\n\n`;
  
  response += `3. **Por tipo** - Me diga o tipo de documento\n`;
  response += `   - Ex: *"propostas"*, *"relatórios"*, *"contratos"*, *"apresentações"*\n\n`;

  response += `4. **Listar todos** - Digite *"listar todos"* para ver a lista completa\n\n`;

  // Mostrar resumo de períodos disponíveis
  if (years && years.length > 0) {
    response += `### 📅 Períodos Disponíveis:\n`;
    years.slice(0, 4).forEach((yearData: any) => {
      response += `- **${yearData.year}**: ${yearData.count} documentos\n`;
    });
    
    // Mostrar opções rápidas
    if (periods && periods.length > 0) {
      const recentPeriod = periods.find((p: any) => p.value === 'last_90' && p.count > 0);
      if (recentPeriod) {
        response += `- **Últimos 90 dias**: ${recentPeriod.count} documentos\n`;
      }
    }
  }

  response += `\n---\n*Dica: Você também pode fazer perguntas sobre o conteúdo, ex: "o que fala sobre inovação?"*`;

  return response;
}

/**
 * Detecta busca por nome de arquivo na query
 */
function detectFileNameSearch(query: string): { hasFileName: boolean; searchTerm: string | null } {
  // Padrões para detectar busca por nome
  const patterns = [
    /(?:documento|arquivo|doc)\s+(?:chamado|com\s+nome|denominado)\s+["']?([^"'\n]+)["']?/i,
    /(?:buscar?|encontrar?|procurar?|achar?)\s+(?:o\s+)?(?:documento|arquivo)?\s*["']?([^"'\n]{3,})["']?/i,
    /(?:documento|arquivo)\s+["']([^"']+)["']/i,
    /["']([^"'\n]{3,})["']/i, // Qualquer coisa entre aspas
  ];

  for (const pattern of patterns) {
    const match = query.match(pattern);
    if (match && match[1]) {
      const term = match[1].trim();
      if (term.length >= 3) {
        return { hasFileName: true, searchTerm: term };
      }
    }
  }

  return { hasFileName: false, searchTerm: null };
}

/**
 * Detecta busca por tipo de documento
 */
function detectDocTypeSearch(query: string): { hasType: boolean; docType: string | null } {
  const typePatterns: Record<string, RegExp> = {
    'proposta': /(?:propos(?:ta|tas)|proposal)/i,
    'relatorio': /(?:relat(?:ório|orios|orio)|report)/i,
    'contrato': /(?:contrat(?:o|os)|contract)/i,
    'ata': /(?:ata(?:s)?|minutes)/i,
    'briefing': /(?:briefing(?:s)?|brief)/i,
    'apresentacao': /(?:apresenta(?:ção|coes|cao)|presentation)/i,
    'planejamento': /(?:planejament(?:o|os)|planning)/i,
  };

  for (const [type, pattern] of Object.entries(typePatterns)) {
    if (pattern.test(query)) {
      return { hasType: true, docType: type };
    }
  }

  return { hasType: false, docType: null };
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
      activeProject = null,
      // Novos parâmetros para fluxo guiado
      guidedFlowState = null  // 'awaiting_period_choice' | null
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
    console.log('[bakery-chat] Estado do fluxo guiado:', guidedFlowState);

    // ========================================
    // DETECTAR INTENÇÕES
    // ========================================
    const wantsAllNames = detectListAllNamesIntent(query);
    const wantsList = detectListIntent(query);
    const wantsRecent = detectRecentIntent(query);
    const wantsCount = detectCountIntent(query);
    const readIntent = detectReadIntent(query);
    const wantsSummary = detectSummaryIntent(query);
    const dateNavIntent = detectDateNavigationIntent(query);
    const periodChoice = detectPeriodChoice(query);

    console.log('[bakery-chat] Intenções detectadas:', { 
      wantsAllNames,
      wantsList, 
      wantsRecent, 
      wantsCount, 
      wantsRead: readIntent.wantsRead, 
      fileName: readIntent.fileName,
      wantsSummary,
      wantsDateNav: dateNavIntent.wantsDateNav,
      isPeriodChoice: periodChoice.isPeriodChoice
    });

    // ========================================
    // RESUMO DE DOCUMENTO (prioridade alta)
    // - Captura casos onde o usuário cola "Tipo/Caminho" e a intenção vira "doc_type"
    // ========================================
    if (wantsSummary) {
      const extractedFileName =
        extractFileNameFromRichQuery(query) ||
        (readIntent.wantsRead ? readIntent.fileName : null);

      if (extractedFileName) {
        console.log('[bakery-chat] Resumo solicitado para:', extractedFileName);

        const docData = await readDocument(extractedFileName, activeProject);

        if (docData?.found && docData.document) {
          const doc = docData.document;
          const fullContent = doc.fullContent || '';
          const truncated = fullContent.length > 30000;
          const summary = await summarizeDocumentWithOpenAI({
            openAIKey: openAIKey,
            fileName: doc.file_name || extractedFileName,
            content: fullContent,
            language: 'pt-BR',
          });

          let response = `## Resumo — ${doc.file_name || extractedFileName}\n\n`;
          response += summary;
          if (truncated) {
            response += `\n\n---\n*Obs.: o documento é longo; o resumo foi gerado a partir de um recorte inicial do conteúdo (até 30k caracteres).*`;
          }

          return new Response(
            JSON.stringify({
              success: true,
              response,
              documentData: {
                file_name: doc.file_name,
                path_full: doc.path_full,
                tipo_documento: doc.tipo_documento,
                cliente_guess: doc.cliente_guess,
                projeto_guess: doc.projeto_guess,
                word_count: doc.word_count,
                created_at: doc.created_at,
              },
              intent: 'summary',
              guidedFlowState: null,
            }),
            { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          );
        }
      }
    }

    // ========================================
    // LISTAR TODOS OS NOMES DE DOCUMENTOS (prioridade máxima)
    // ========================================
    if (wantsAllNames) {
      console.log('[bakery-chat] Usuário quer TODOS os nomes de documentos');

      const requestedPage = extractPageNumber(query) || 1;
      const allNamesData = await fetchAllDocumentNames(activeProject, requestedPage, 200);
      
      if (allNamesData && allNamesData.documents.length > 0) {
        const formattedResponse = formatDocumentsList(allNamesData, activeProject);
        
        return new Response(
          JSON.stringify({
            success: true,
            response: formattedResponse,
            documentData: allNamesData,
            intent: 'list_all_names',
            guidedFlowState: null
          }),
          { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }
    }

    // ========================================
    // FLUXO GUIADO: Usuário escolheu um período
    // ========================================
    if (guidedFlowState === 'awaiting_period_choice' && periodChoice.isPeriodChoice) {
      console.log('[bakery-chat] Processando escolha de período:', periodChoice);
      
      const docsData = await fetchDocumentsByDate(
        activeProject, 
        periodChoice.period!, 
        periodChoice.year,
        1,
        30
      );
      
      if (docsData && docsData.documents.length > 0) {
        const formattedResponse = formatDocumentsList(docsData, activeProject);
        
        return new Response(
          JSON.stringify({
            success: true,
            response: formattedResponse,
            documentData: docsData,
            intent: 'by_date',
            guidedFlowState: null // Resetar estado
          }),
          { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }
    }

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

        let response = `## ${doc.file_name}\n\n`;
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

    // ========================================
    // FLUXO GUIADO: Oferecer opções de busca (quando projeto tem muitos docs)
    // ========================================
    if ((wantsList || dateNavIntent.wantsDateNav) && activeProject) {
      // Buscar informações de períodos
      const dateRanges = await fetchDateRanges(activeProject);
      
      if (dateRanges && dateRanges.totalDocuments > 50) {
        // Projeto tem muitos documentos, oferecer fluxo guiado FLEXÍVEL
        const guidedPrompt = generateGuidedSearchPrompt(dateRanges, activeProject);
        
        return new Response(
          JSON.stringify({
            success: true,
            response: guidedPrompt,
            dateRanges,
            intent: 'guided_search',
            guidedFlowState: 'awaiting_search_criteria' // Estado mais flexível
          }),
          { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }
    }

    // ========================================
    // BUSCA POR NOME DE ARQUIVO (resposta ao fluxo guiado ou direto)
    // ========================================
    const fileNameSearch = detectFileNameSearch(query);
    if (fileNameSearch.hasFileName && fileNameSearch.searchTerm) {
      console.log('[bakery-chat] Buscando por nome:', fileNameSearch.searchTerm);
      
      const docData = await readDocument(fileNameSearch.searchTerm, activeProject);
      
      if (docData?.found && docData.document) {
        const doc = docData.document;
        const date = doc.created_at 
          ? new Date(doc.created_at).toLocaleDateString('pt-BR') 
          : 'Data desconhecida';

        let response = `## ${doc.file_name}\n\n`;
        response += `**Informações do Documento:**\n`;
        response += `- **Tipo:** ${doc.tipo_documento || 'Geral'}\n`;
        response += `- **Cliente:** ${doc.cliente_guess || 'N/A'}\n`;
        response += `- **Projeto:** ${doc.projeto_guess || 'N/A'}\n`;
        response += `- **Palavras:** ${(doc.word_count || 0).toLocaleString()}\n`;
        response += `- **Data:** ${date}\n\n`;
        
        // Mostrar preview do conteúdo
        const content = doc.fullContent || '';
        const preview = content.slice(0, 3000);
        response += `### Preview do Conteúdo\n\n${preview}`;
        
        if (content.length > 3000) {
          response += `\n\n---\n*[Preview - ${(content.length / 1000).toFixed(1)}k caracteres no total. Pergunte sobre algo específico do documento.]*`;
        }

        if (docData.alternativeCount > 0) {
          response += `\n\n---\n*Encontrados ${docData.alternativeCount + 1} documentos com nome similar. Mostrando o mais recente.*`;
        }

        return new Response(
          JSON.stringify({ 
            success: true, 
            response,
            documentData: doc,
            intent: 'file_search',
            guidedFlowState: null
          }),
          { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }
    }

    // ========================================
    // BUSCA POR TIPO DE DOCUMENTO
    // ========================================
    const docTypeSearch = detectDocTypeSearch(query);
    if (docTypeSearch.hasType && docTypeSearch.docType) {
      console.log('[bakery-chat] Buscando por tipo:', docTypeSearch.docType);
      
      const bakeryUrl = Deno.env.get('BAKERY_SUPABASE_URL');
      const bakeryKey = Deno.env.get('BAKERY_SUPABASE_SERVICE_KEY');
      
      if (bakeryUrl && bakeryKey) {
        const bakeryClient = createClient(bakeryUrl, bakeryKey);
        
        let query_db = bakeryClient
          .from('stg_docs_embedded')
          .select('item_id, file_name, file_ext, tipo_documento, cliente_guess, projeto_guess, word_count, created_at')
          .ilike('tipo_documento', `%${docTypeSearch.docType}%`)
          .order('created_at', { ascending: false })
          .limit(30);

        if (activeProject) {
          query_db = query_db.ilike('projeto_guess', `%${activeProject}%`);
        }

        const { data: docs, error } = await query_db;

        if (!error && docs && docs.length > 0) {
          const formattedData = { documents: docs, action: 'type_search' };
          const formattedResponse = formatDocumentsList(formattedData, activeProject);
          
          return new Response(
            JSON.stringify({
              success: true,
              response: `## Documentos do tipo "${docTypeSearch.docType}"\n\n` + formattedResponse,
              documentData: formattedData,
              intent: 'type_search',
              guidedFlowState: null
            }),
            { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          );
        }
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
- **Documentos por período**: Sugira ao usuário filtrar por período (ex: "últimos 30 dias", "ano 2024")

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
