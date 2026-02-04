import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

// ============================================================================
// TYPES
// ============================================================================

interface Intent {
  type: 'count' | 'list_documents' | 'list_projects' | 'read_document' | 'search';
  confidence: number;
  params?: Record<string, string>;
}

interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

interface DocumentSource {
  fileName: string;
  project: string;
  client?: string;
  similarity?: number;
}

// ============================================================================
// INTENT DETECTION (Heuristic - No LLM)
// ============================================================================

function detectIntent(query: string, history: ChatMessage[] = []): Intent {
  const q = query.toLowerCase().trim();
  const qClean = q.replace(/[?!.,]+$/, '').trim(); // Remove trailing punctuation
  
  // Greeting / conversational patterns
  if (/^(oi|olá|ei|e aí|tudo bem|bom dia|boa tarde|boa noite|hello|hi)\b/i.test(q)) {
    return { type: 'search', confidence: 0.5, params: { isGreeting: 'true' } };
  }
  
  // ============================================================================
  // CONVERSATIONAL CONTEXT - Check history to understand follow-ups
  // ============================================================================
  const lastAssistantMsg = history.filter(m => m.role === 'assistant').slice(-1)[0]?.content || '';
  const lastUserMsg = history.filter(m => m.role === 'user').slice(-1)[0]?.content || '';
  
  // Detect if user is asking about a PROJECT/CLIENT mentioned in the previous context
  // "liste esses aqui Oxiteno", "mostre os da Vale", "docs do Heineken"
  const projectListMatch = qClean.match(/(?:liste|mostre|traga|exiba|veja)?\s*(?:os\s+)?(?:esses?|aqui|da?o?s?)\s*(?:docs?|documentos?|arquivos?)?\s*(?:da?o?s?)?\s*(oxiteno|natura|heineken|vale|suzano|nuclea|hbsa|l'oréal|loreal|suvinil|holcim|foresea|ucb\s*pharma|johnson|fleury|mondelez|renner|syngenta|neoenergia|nexa|tecnored|santander|ifood|unilever)/i);
  if (projectListMatch) {
    console.log('[knowledge-chat] Detected project list request:', projectListMatch[1]);
    return { type: 'list_documents', confidence: 0.95, params: { clientFilter: projectListMatch[1] } };
  }
  
  // Also match "docs da Oxiteno" directly
  const docsOfClientMatch = qClean.match(/(?:docs?|documentos?|arquivos?)\s+(?:da?o?s?)\s*(oxiteno|natura|heineken|vale|suzano|nuclea|hbsa|l'oréal|loreal|suvinil|holcim|foresea|ucb\s*pharma|johnson|fleury|mondelez|renner|syngenta|neoenergia|nexa|tecnored|santander|ifood|unilever)/i);
  if (docsOfClientMatch) {
    console.log('[knowledge-chat] Detected docs of client:', docsOfClientMatch[1]);
    return { type: 'list_documents', confidence: 0.95, params: { clientFilter: docsOfClientMatch[1] } };
  }
  
  // Follow-up questions about quantity - "somente 10?", "só esses?", "tem mais?", "todos?"
  if (/^(?:somente|apenas|só|soó|so)\s*\d+$|^(?:tem|há|existe)\s*mais|^(?:só|apenas)\s*(?:esses?|isso)$|^(?:são\s+)?(?:só|apenas|somente)\s+(?:esses?|isso)$|^(?:e\s+)?(?:os\s+)?outros$|^todos$|^mais\s+projetos?|^(?:mostre?|liste?|exiba?)\s*(?:mais|todos)/i.test(qClean)) {
    console.log('[knowledge-chat] Detected follow-up: showAll=true');
    return { type: 'list_projects', confidence: 0.95, params: { showAll: 'true' } };
  }
  
  // Detect "total", "somando" - user is questioning the count/total
  if (/(?:somando|total|soma)\s+(?:tudo|todos?|é|seria|dá)|^na\s+verdade\s+são\s+mais|^são\s+mais\s+de/i.test(qClean)) {
    console.log('[knowledge-chat] Detected total count question');
    return { type: 'count', confidence: 0.95 };
  }
  
  // List documents with specific project (BEFORE list_projects)
  if (/(?:liste|mostre|traga|exiba).*(?:documento|doc|arquivo).*(?:d[ao]\s+projeto|projeto)/i.test(q)) {
    return { type: 'list_documents', confidence: 0.95 };
  }
  
  // "liste todos projetos" - should return all
  if (/liste\s+(?:todos?\s+)?(?:os\s+)?projetos?|todos?\s+(?:os\s+)?projetos?/i.test(q)) {
    console.log('[knowledge-chat] Detected list ALL projects');
    return { type: 'list_projects', confidence: 0.95, params: { showAll: 'true' } };
  }
  
  // List projects patterns (check BEFORE count to catch "quais são os projetos")
  if (/quais\s+(são\s+)?(os\s+)?projeto|projetos\s+(que\s+)?tem|projetos\s+disponíveis|liste.*projeto[s]?(?!\s+\w)|mostre.*projeto[s]?$/i.test(q)) {
    return { type: 'list_projects', confidence: 0.95 };
  }
  
  // Count PROJECTS specifically (before general count)
  if (/quantos?\s+(projetos?|clients?|clientes?)\s*(tem|existem?|há|são)?/i.test(q)) {
    return { type: 'list_projects', confidence: 0.95, params: { countOnly: 'true' } };
  }
  
  // Count documents for specific CLIENT - "A Vale tem quantos docs?", "Quantos da Natura?", "quantos documentos a Vale tem"
  // Lista extensa de clientes conhecidos
  const knownClients = 'natura|heineken|vale|suzano|nuclea|hbsa|l\'oréal|loreal|suvinil|holcim|foresea|ucb\\s*pharma|johnson|fleury|mondelez|renner|syngenta|neoenergia|nexa|tecnored|santander|ifood|unilever|oxiteno';
  
  // Padrão 1: "A Vale tem quantos docs?"
  const clientPattern1 = new RegExp(`(?:^a?\\s*)?(${knownClients})[\\s,]*(?:tem\\s+)?quantos?`, 'i');
  // Padrão 2: "Quantos docs da Natura?"
  const clientPattern2 = new RegExp(`quantos?\\s+(?:docs?|documentos?|arquivos?)\\s+(?:da?|do?|tem)\\s+(${knownClients})`, 'i');
  // Padrão 3: "quantos documentos a Vale tem" - NOVO
  const clientPattern3 = new RegExp(`quantos?\\s+(?:docs?|documentos?|arquivos?)\\s+(?:a|o)\\s+(${knownClients})\\s+tem`, 'i');
  // Padrão 4: "liste quantos docs a Vale tem"
  const clientPattern4 = new RegExp(`(?:liste|mostre|traga).*quantos?\\s+(?:docs?|documentos?|arquivos?)\\s+(?:a|o)\\s+(${knownClients})`, 'i');
  
  const clientCountMatch = q.match(clientPattern1) || q.match(clientPattern2) || q.match(clientPattern3) || q.match(clientPattern4);
  if (clientCountMatch) {
    const clientName = clientCountMatch[1];
    console.log('[knowledge-chat] Detected client count request for:', clientName);
    return { type: 'count', confidence: 0.95, params: { clientFilter: clientName } };
  }
  
  // Semantic search patterns - requires RAG
  if (/(falam?|mencionam?|tratam?|discutem?|abordam?|fale|conte|explique|insights?|principais?|resuma.*sobre|resuma.*insights)\s+(sobre|de|a respeito|os|as)/i.test(q)) {
    return { type: 'search', confidence: 0.85 };
  }
  
  // "O que você sabe sobre X", "Me fale sobre X"
  if (/(?:o\s+que\s+(?:você\s+)?sabe|me\s+(?:fale|conte|diga)|fale\s+sobre|sobre\s+o\s+que)/i.test(q)) {
    return { type: 'search', confidence: 0.85 };
  }
  
  // "Resuma" followed by topic (not document name)
  if (/resuma\s+(?:os|as|o|a)?\s*(?:principais?|melhores?|insights?|pontos?|informações)/i.test(q)) {
    return { type: 'search', confidence: 0.85 };
  }
  
  // Simple count patterns
  if (/quantos?\s+(?:documento|doc|arquivo)|contagem|total\s+de\s+(?:documento|doc)|número\s+de\s+(?:documento|doc)|quantidad/i.test(q)) {
    return { type: 'count', confidence: 0.95 };
  }
  
  // List documents patterns
  if (/^liste|mostre.*doc|traga.*doc|quais doc|exiba.*arquivo|listar doc/i.test(q)) {
    return { type: 'list_documents', confidence: 0.9 };
  }
  
  // Read/explain SPECIFIC document patterns
  if (/(?:leia|abra|conteúdo\s+d[eo])\s+(?:o\s+)?(?:documento|arquivo|doc)/i.test(q)) {
    return { type: 'read_document', confidence: 0.85 };
  }
  
  // "Resuma o documento X" - read document
  if (/resuma?\s+(?:o\s+)?(?:documento|arquivo|doc)\s+/i.test(q)) {
    return { type: 'read_document', confidence: 0.85 };
  }
  
  // Fallback: semantic search
  return { type: 'search', confidence: 0.7 };
}

// ============================================================================
// HELPER: Clean query from punctuation
// ============================================================================

function cleanQueryForFilter(text: string): string {
  // Remove punctuation marks that shouldn't be part of filters
  return text.replace(/[?!.,;:'"]+/g, '').trim();
}

// ============================================================================
// PARAMETER EXTRACTION
// ============================================================================

function extractProjectFilter(query: string): string | null {
  const cleanQuery = cleanQueryForFilter(query);
  
  // Exclude "cliente" as a project name
  const excludeWords = ['cliente', 'projeto', 'documento', 'documentos', 'arquivo', 'arquivos'];
  
  // Match patterns like "projeto Vale", "do projeto X", "projeto: X"
  const patterns = [
    /projeto\s+["']?([a-záàâãéèêíïóôõöúçñ0-9\s&-]+?)["']?(?:\s|$)/i,
    /do\s+projeto\s+["']?([a-záàâãéèêíïóôõöúçñ0-9\s&-]+?)["']?(?:\s|$)/i,
  ];
  
  for (const pattern of patterns) {
    const match = cleanQuery.match(pattern);
    if (match && match[1].length > 1) {
      const name = match[1].trim();
      if (!excludeWords.includes(name.toLowerCase())) {
        return name;
      }
    }
  }
  return null;
}

function extractClientFilter(query: string): string | null {
  const cleanQuery = cleanQueryForFilter(query);
  
  // Match patterns like "cliente Natura", "do cliente X"
  const patterns = [
    /cliente\s+["']?([a-záàâãéèêíïóôõöúçñ0-9\s&-]+?)["']?(?:\s|$)/i,
    /do\s+cliente\s+["']?([a-záàâãéèêíïóôõöúçñ0-9\s&-]+?)["']?(?:\s|$)/i,
    /d[ao]\s+["']?(natura|heineken|vale|suzano|nuclea|hbsa|l'oréal|loreal|suvinil|holcim|ucb\s*pharma|johnson)["']?/i,
  ];
  
  for (const pattern of patterns) {
    const match = cleanQuery.match(pattern);
    if (match && match[1].length > 1) {
      return match[1].trim();
    }
  }
  return null;
}

function extractYearFilter(query: string): number | null {
  // Match patterns like "de 2025", "2024", "ano 2023"
  const match = query.match(/(?:de\s+|ano\s+)?(\d{4})/);
  if (match) {
    const year = parseInt(match[1]);
    if (year >= 2000 && year <= 2100) return year;
  }
  return null;
}

function extractLimit(query: string): number {
  // Match patterns like "liste 10", "traga 20", "top 5"
  const match = query.match(/(?:liste|traga|mostre|top)\s+(\d+)/i);
  if (match) {
    const limit = parseInt(match[1]);
    return Math.min(Math.max(limit, 1), 100);
  }
  return 10; // Default
}

function extractDocumentName(query: string): string | null {
  // Match patterns like "documento X.pdf", "arquivo Y", "o documento Z"
  const patterns = [
    /documento\s+["']?([^"']+\.pdf)["']?/i,
    /arquivo\s+["']?([^"']+)["']?/i,
    /(?:leia|abra|explique|resuma)\s+(?:o\s+)?["']?([^"'\n]+?)["']?(?:\s|$)/i,
  ];
  
  for (const pattern of patterns) {
    const match = query.match(pattern);
    if (match && match[1].length > 2) return match[1].trim();
  }
  return null;
}

// ============================================================================
// DATABASE OPERATIONS
// ============================================================================

async function executeCount(
  bakeryClient: any,
  projectFilter: string | null,
  clientFilter: string | null
): Promise<{ count: number; project: string | null; client: string | null }> {
  // Use stg_docs_embedded (tem as colunas projeto_guess e cliente_guess)
  let query = bakeryClient.from('stg_docs_embedded').select('*', { count: 'exact', head: true });
  
  if (projectFilter) {
    query = query.ilike('projeto_guess', `%${projectFilter}%`);
  }
  
  if (clientFilter) {
    query = query.ilike('cliente_guess', `%${clientFilter}%`);
  }
  
  const { count, error } = await query;
  
  if (error) {
    console.error('[knowledge-chat] Count error:', error);
    throw error;
  }
  
  return { count: count || 0, project: projectFilter, client: clientFilter };
}

async function executeListDocuments(
  bakeryClient: any,
  projectFilter: string | null,
  clientFilter: string | null,
  yearFilter: number | null,
  limit: number
): Promise<any[]> {
  // Use stg_docs_embedded (tem as colunas completas)
  let query = bakeryClient
    .from('stg_docs_embedded')
    .select('item_id, file_name, file_ext, tipo_documento, projeto_guess, cliente_guess, escopo, word_count, path_full')
    .order('file_name', { ascending: true })
    .limit(limit);
  
  if (projectFilter) {
    query = query.ilike('projeto_guess', `%${projectFilter}%`);
  }
  
  if (clientFilter) {
    query = query.ilike('cliente_guess', `%${clientFilter}%`);
  }
  
  const { data, error } = await query;
  
  if (error) {
    console.error('[knowledge-chat] List documents error:', error);
    throw error;
  }
  
  return data || [];
}

async function executeListProjects(bakeryClient: any, limit: number): Promise<any[]> {
  console.log('[knowledge-chat] Listing projects with stg_docs_embedded, limit:', limit);
  
  // Use stg_docs_embedded (tem as colunas projeto_guess e cliente_guess)
  // Supabase tem limite de 1000 rows, então paginar
  
  try {
    // First, get total count
    const { count: totalCount, error: countError } = await bakeryClient
      .from('stg_docs_embedded')
      .select('*', { count: 'exact', head: true });
    
    console.log('[knowledge-chat] Total documents in stg_docs_embedded:', totalCount);
    
    // Paginate to fetch all documents
    const allDocs: any[] = [];
    const pageSize = 1000;
    let offset = 0;
    
    while (true) {
      const { data, error } = await bakeryClient
        .from('stg_docs_embedded')
        .select('projeto_guess, cliente_guess')
        .range(offset, offset + pageSize - 1);
      
      if (error) {
        console.error('[knowledge-chat] Pagination error at offset', offset, ':', error);
        break;
      }
      
      if (!data || data.length === 0) break;
      
      allDocs.push(...data);
      console.log('[knowledge-chat] Fetched batch:', data.length, 'total so far:', allDocs.length);
      
      // If we got less than pageSize, we're done
      if (data.length < pageSize) break;
      
      offset += pageSize;
      
      // Safety limit - don't fetch more than 20k
      if (offset >= 20000) break;
    }
    
    console.log('[knowledge-chat] Total docs fetched for aggregation:', allDocs.length);
    
    // Aggregate by cliente_guess (primary) OR projeto_guess (fallback)
    const projectMap = new Map<string, { project: string; client: string; doc_count: number }>();
    
    for (const doc of allDocs) {
      const client = (doc.cliente_guess || '').trim();
      const project = (doc.projeto_guess || '').trim();
      
      // Determine the best key to use
      let key = client || project;
      
      // If both are empty, group as unclassified
      if (!key) {
        key = '__unclassified__';
      }
      
      const existing = projectMap.get(key) || { 
        project: key === '__unclassified__' ? 'Documentos Gerais (Sem Projeto)' : (project || client), 
        client: client || project, 
        doc_count: 0 
      };
      existing.doc_count++;
      projectMap.set(key, existing);
    }
    
    // Convert to array and sort by doc_count
    const result = Array.from(projectMap.values())
      .sort((a, b) => b.doc_count - a.doc_count)
      .slice(0, limit);
    
    // Calculate total
    const totalDocs = result.reduce((sum, p) => sum + p.doc_count, 0);
    console.log('[knowledge-chat] Aggregated projects:', result.length, 'total docs aggregated:', totalDocs);
    
    return result;
    
  } catch (e) {
    console.error('[knowledge-chat] executeListProjects exception:', e);
    return [];
  }
}

async function executeReadDocument(
  bakeryClient: any,
  documentName: string
): Promise<{ document: any; chunks: any[] } | null> {
  // Find document by name
  const { data: docs, error: docError } = await bakeryClient
    .from('stg_docs_embedded')
    .select('item_id, file_name, tipo_documento, projeto_guess, cliente_guess, word_count')
    .ilike('file_name', `%${documentName}%`)
    .limit(1);
  
  if (docError || !docs?.length) {
    console.log('[knowledge-chat] Document not found:', documentName);
    return null;
  }
  
  const doc = docs[0];
  
  // Get all chunks for this document
  const { data: chunks, error: chunkError } = await bakeryClient
    .from('stg_chunks_embedded')
    .select('chunk_index, text_chunk, clean_text, word_count')
    .eq('item_id', doc.item_id)
    .order('chunk_index', { ascending: true });
  
  if (chunkError) {
    console.error('[knowledge-chat] Chunks error:', chunkError);
    throw chunkError;
  }
  
  return { document: doc, chunks: chunks || [] };
}

async function executeHybridSearch(
  bakeryClient: any,
  query: string,
  projectFilter: string | null,
  openaiKey: string
): Promise<any[]> {
  console.log('[knowledge-chat] Starting hybrid search for:', query.substring(0, 50));
  
  // 1. Generate embedding for query
  const embeddingResponse = await fetch('https://api.openai.com/v1/embeddings', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${openaiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: 'text-embedding-3-small',
      input: query,
    }),
  });
  
  if (!embeddingResponse.ok) {
    console.error('[knowledge-chat] Embedding failed:', embeddingResponse.status);
    throw new Error(`Embedding failed: ${embeddingResponse.status}`);
  }
  
  const embeddingData = await embeddingResponse.json();
  const embedding = embeddingData.data[0].embedding;
  console.log('[knowledge-chat] Embedding generated');
  
  // 2. Try hybrid search RPC with timeout protection
  try {
    console.log('[knowledge-chat] Trying hybrid_search_chunks RPC');
    const { data, error } = await bakeryClient.rpc('hybrid_search_chunks', {
      query_embedding: embedding,
      query_text: query,
      match_threshold: 0.20, // Slightly higher threshold for speed
      match_count: 20, // Reduced for speed
    });
    
    if (!error && data?.length > 0) {
      console.log('[knowledge-chat] Hybrid search returned:', data.length, 'results');
      if (projectFilter) {
        return data.filter((r: any) => 
          r.projeto_guess?.toLowerCase().includes(projectFilter.toLowerCase())
        );
      }
      return data;
    }
    if (error) {
      console.log('[knowledge-chat] hybrid_search_chunks error:', error.message);
    }
  } catch (e) {
    console.log('[knowledge-chat] hybrid_search_chunks exception:', e);
  }
  
  // 3. Fallback: simple vector search via match_bakery_chunks
  try {
    console.log('[knowledge-chat] Trying match_bakery_chunks fallback');
    const { data, error } = await bakeryClient.rpc('match_bakery_chunks', {
      query_embedding: embedding,
      match_threshold: 0.20,
      match_count: 20,
    });
    
    if (!error && data?.length > 0) {
      console.log('[knowledge-chat] match_bakery_chunks returned:', data.length, 'results');
      if (projectFilter) {
        return data.filter((r: any) => 
          r.projeto_guess?.toLowerCase().includes(projectFilter.toLowerCase())
        );
      }
      return data;
    }
    if (error) {
      console.log('[knowledge-chat] match_bakery_chunks error:', error.message);
    }
  } catch (e) {
    console.log('[knowledge-chat] match_bakery_chunks exception:', e);
  }
  
  // 4. Final fallback: simple text search (faster, less accurate)
  console.log('[knowledge-chat] Using text search fallback');
  const keywords = query.split(/\s+/).filter(w => w.length > 3).slice(0, 3);
  const searchTerm = keywords.join(' ');
  
  try {
    const { data: textResults, error } = await bakeryClient
      .from('stg_chunks_embedded')
      .select('id, item_id, chunk_index, text_chunk, clean_text')
      .or(`text_chunk.ilike.%${searchTerm}%,clean_text.ilike.%${searchTerm}%`)
      .limit(20);
    
    if (error) {
      console.log('[knowledge-chat] Text search error:', error.message);
    }
    
    console.log('[knowledge-chat] Text search returned:', textResults?.length || 0, 'results');
    return textResults || [];
  } catch (e) {
    console.log('[knowledge-chat] Text search exception:', e);
    return [];
  }
}

// ============================================================================
// LLM RESPONSE GENERATION
// ============================================================================

async function generateResponse(
  openaiKey: string,
  userMessage: string,
  context: string,
  history: ChatMessage[],
  sources: DocumentSource[]
): Promise<string> {
  const systemPrompt = `Você é um assistente da base de conhecimento "The Bakery".

## REGRAS ABSOLUTAS (CRÍTICAS)

### 1. NUNCA INVENTE DADOS
• PROIBIDO inventar nomes de documentos, projetos ou arquivos
• PROIBIDO criar listas genéricas como "Documento 1", "Documento 2", etc.
• Se não houver dados específicos no CONTEXTO, diga: "Os nomes específicos dos documentos não estão disponíveis no momento."

### 2. USE APENAS O CONTEXTO FORNECIDO
• O CONTEXTO abaixo contém os dados REAIS do banco
• Se houver uma lista de documentos no contexto, mostre ELA (não invente outra)
• Se houver uma contagem no contexto, use ESSE número exato

### 3. SEJA HONESTO
• Se o usuário questionar uma informação ("na verdade são mais de 5000"), use os dados do contexto para confirmar ou corrigir
• Se você não tem a informação específica, diga claramente

## FORMATAÇÃO
• Responda em Português (Brasil)
• Use Markdown: títulos, listas, negrito
• Seja conciso mas completo
• Para listas: mostre os dados EXATOS do contexto

## CONTEXTO ATUAL (DADOS REAIS DO BANCO - USE SOMENTE ESTES)
${context}`;

  const messages = [
    { role: 'system', content: systemPrompt },
    ...history.slice(-6).map(m => ({ role: m.role, content: m.content })),
    { role: 'user', content: userMessage },
  ];

  const response = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${openaiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: 'gpt-4o',
      messages,
      temperature: 0.3,
      max_tokens: 2000,
    }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`OpenAI error: ${response.status} - ${errorText}`);
  }

  const data = await response.json();
  return data.choices[0]?.message?.content || 'Não foi possível gerar uma resposta.';
}

// ============================================================================
// MAIN HANDLER
// ============================================================================

Deno.serve(async (req) => {
  // CORS
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const { message, history = [], activeProject } = await req.json();
    
    if (!message) {
      return new Response(
        JSON.stringify({ error: 'Message is required' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    console.log('[knowledge-chat] Received message:', message.substring(0, 100));

    // Initialize clients
    const bakeryUrl = Deno.env.get('BAKERY_SUPABASE_URL');
    const bakeryKey = Deno.env.get('BAKERY_SUPABASE_SERVICE_KEY');
    const openaiKey = Deno.env.get('OPENAI_API_KEY');

    if (!bakeryUrl || !bakeryKey || !openaiKey) {
      throw new Error('Missing required environment variables');
    }

    const bakeryClient = createClient(bakeryUrl, bakeryKey);

    // Detect intent (pass history for context-aware detection)
    const intent = detectIntent(message, history);
    console.log('[knowledge-chat] Detected intent:', intent.type, 'confidence:', intent.confidence, 'params:', intent.params);

    // Extract parameters (prefer intent params over extraction)
    const projectFilter = extractProjectFilter(message) || activeProject || null;
    // Use clientFilter from intent params first, then from extraction
    const clientFilter = intent.params?.clientFilter || extractClientFilter(message);
    const yearFilter = extractYearFilter(message);
    // Use higher limit when listing documents for a specific client
    const baseLimit = extractLimit(message);
    const limit = (intent.type === 'list_documents' && clientFilter) ? 100 : baseLimit;
    const documentName = extractDocumentName(message);

    console.log('[knowledge-chat] Filters:', { projectFilter, clientFilter, yearFilter, limit, documentName });

    let context = '';
    let sources: DocumentSource[] = [];

    // Execute based on intent
    switch (intent.type) {
      case 'count': {
        const result = await executeCount(bakeryClient, projectFilter, clientFilter);
        let countContext = `Total de documentos`;
        if (result.client) countContext += ` do cliente "${result.client}"`;
        if (result.project) countContext += ` do projeto "${result.project}"`;
        context = `${countContext}: ${result.count}`;
        break;
      }

      case 'list_documents': {
        // Use clientFilter as projectFilter when searching by client name
        const effectiveFilter = clientFilter || projectFilter;
        const docs = await executeListDocuments(bakeryClient, null, effectiveFilter, yearFilter, limit);
        
        if (docs.length === 0) {
          context = clientFilter 
            ? `Nenhum documento encontrado para o cliente/projeto "${clientFilter}".`
            : 'Nenhum documento encontrado com os filtros especificados.';
        } else {
          const filterName = clientFilter || projectFilter || 'todos';
          context = `## Documentos de "${filterName}" (${docs.length} encontrados):\n\n`;
          docs.forEach((doc, i) => {
            context += `${i + 1}. **${doc.file_name}**\n`;
            context += `   - Projeto: ${doc.projeto_guess || 'N/A'}\n`;
            context += `   - Tipo: ${doc.tipo_documento || 'N/A'}\n`;
            context += `   - Data: ${doc.created_at?.split('T')[0] || 'N/A'}\n\n`;
            sources.push({
              fileName: doc.file_name,
              project: doc.projeto_guess || '',
              client: doc.cliente_guess,
            });
          });
          context += `\n**Estes são os nomes reais dos documentos na base.**`;
        }
        break;
      }

      case 'list_projects': {
        // If showAll or countOnly, fetch more projects
        const fetchLimit = (intent.params?.showAll || intent.params?.countOnly) ? 100 : limit;
        const projects = await executeListProjects(bakeryClient, fetchLimit);
        if (projects.length === 0) {
          context = 'Nenhum projeto encontrado na base.';
        } else {
          // If user just asked for count, provide summary
          if (intent.params?.countOnly) {
            context = `Existem **${projects.length} projetos** na base de conhecimento.\n\n`;
            context += `Os projetos com mais documentos são:\n`;
            projects.slice(0, 5).forEach((p, i) => {
              context += `${i + 1}. **${p.project || p.projeto}** - ${p.count || p.doc_count || '?'} documentos\n`;
            });
          } else if (intent.params?.showAll) {
            // Show ALL projects when user asks "tem mais?", "somente 10?"
            // Return directly without LLM processing to avoid truncation
            let directResponse = `Sim! Temos **${projects.length} projetos** na base. Aqui está a lista completa:\n\n`;
            projects.forEach((p, i) => {
              directResponse += `${i + 1}. **${p.project || p.projeto}** - ${p.count || p.doc_count || '?'} documentos\n`;
            });
            return new Response(
              JSON.stringify({
                response: directResponse,
                sources: [],
                intent: 'list_projects',
                confidence: 0.95,
              }),
              { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            );
          } else {
            context = `Aqui estão os projetos disponíveis:\n\n`;
            projects.forEach((p, i) => {
              context += `${i + 1}. **${p.project || p.projeto}** - ${p.count || p.doc_count || '?'} documentos\n`;
              if (p.client || p.cliente) context += `   Cliente: ${p.client || p.cliente}\n`;
            });
            if (projects.length >= limit) {
              context += `\n*Mostrando os top ${limit}. Pergunte "mostre todos os projetos" para ver mais.*`;
            }
          }
        }
        break;
      }

      case 'read_document': {
        if (!documentName) {
          context = 'Por favor, especifique o nome do documento que deseja ler.';
        } else {
          const result = await executeReadDocument(bakeryClient, documentName);
          if (!result) {
            context = `Documento "${documentName}" não encontrado na base.`;
          } else {
            const { document, chunks } = result;
            const fullText = chunks.map(c => c.text_chunk || c.clean_text).join('\n\n');
            // Truncate if too long
            const truncatedText = fullText.length > 15000 ? fullText.substring(0, 15000) + '...[truncado]' : fullText;
            
            context = `## Documento: ${document.file_name}\n`;
            context += `- Projeto: ${document.projeto_guess || 'N/A'}\n`;
            context += `- Cliente: ${document.cliente_guess || 'N/A'}\n`;
            context += `- Tipo: ${document.tipo_documento || 'N/A'}\n`;
            context += `- Palavras: ${document.word_count || chunks.reduce((sum, c) => sum + (c.word_count || 0), 0)}\n\n`;
            context += `### Conteúdo:\n${truncatedText}`;
            
            sources.push({
              fileName: document.file_name,
              project: document.projeto_guess || '',
              client: document.cliente_guess,
            });
          }
        }
        break;
      }

      case 'search':
      default: {
        // Handle greeting without full search
        if (intent.params?.isGreeting) {
          context = 'O usuário está cumprimentando. Responda de forma amigável e pergunte como pode ajudar com a base de conhecimento.';
          break;
        }
        
        const results = await executeHybridSearch(bakeryClient, message, projectFilter, openaiKey);
        
        if (results.length === 0) {
          context = 'Não encontrei informações relevantes na base para essa consulta.';
        } else {
          // Group by document
          const docMap = new Map<string, { doc: any; chunks: any[] }>();
          for (const r of results) {
            const key = r.item_id || r.id;
            if (!docMap.has(key)) {
              docMap.set(key, { doc: r, chunks: [] });
            }
            docMap.get(key)!.chunks.push(r);
          }
          
          context = `Encontrei ${results.length} trechos relevantes em ${docMap.size} documentos:\n\n`;
          
          let docIndex = 1;
          for (const [, { doc, chunks }] of docMap) {
            const docName = doc.file_name || `Documento ${docIndex}`;
            context += `### [${docName}]\n`;
            context += `Projeto: ${doc.projeto_guess || 'N/A'} | Relevância: ${Math.round((doc.similarity || 0.5) * 100)}%\n\n`;
            
            // Add top chunks from this doc
            const topChunks = chunks.slice(0, 3);
            topChunks.forEach(chunk => {
              const text = (chunk.text_chunk || chunk.clean_text || '').substring(0, 500);
              context += `> ${text}...\n\n`;
            });
            
            sources.push({
              fileName: docName,
              project: doc.projeto_guess || '',
              client: doc.cliente_guess,
              similarity: doc.similarity,
            });
            
            docIndex++;
            if (docIndex > 5) break; // Limit to 5 docs in context
          }
        }
        break;
      }
    }

    // Generate natural response with LLM
    const response = await generateResponse(openaiKey, message, context, history, sources);

    console.log('[knowledge-chat] Response generated, sources:', sources.length);

    return new Response(
      JSON.stringify({
        response,
        sources,
        intent: intent.type,
        confidence: intent.confidence,
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );

  } catch (error) {
    console.error('[knowledge-chat] Error:', error);
    return new Response(
      JSON.stringify({ 
        error: error.message || 'Internal server error',
        response: 'Desculpe, ocorreu um erro ao processar sua solicitação. Por favor, tente novamente.'
      }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
