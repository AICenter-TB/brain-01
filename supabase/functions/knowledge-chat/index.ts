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
// KNOWN CLIENTS (Centralized list)
// ============================================================================

const KNOWN_CLIENTS = [
  'natura', 'heineken', 'vale', 'suzano', 'nuclea', 'hbsa', 
  "l'oréal", 'loreal', 'suvinil', 'holcim', 'foresea', 
  'ucb pharma', 'johnson', 'fleury', 'mondelez', 'renner', 
  'syngenta', 'neoenergia', 'nexa', 'tecnored', 'santander', 
  'ifood', 'unilever', 'oxiteno', 'grupo emtel', 'pepsico',
  'mercedes', 'volvo', 'telefonica', 'vivo', 'itau', 'bradesco',
  'ambev', 'coca-cola', 'nestle', 'danone', 'bayer'
];

const KNOWN_CLIENTS_REGEX = KNOWN_CLIENTS.map(c => c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');

// ============================================================================
// INTENT DETECTION (Heuristic - No LLM)
// ============================================================================

function detectIntent(query: string, history: ChatMessage[] = []): Intent {
  const q = query.toLowerCase().trim();
  const qClean = q.replace(/[?!.,]+$/, '').trim();
  
  // Greeting patterns
  if (/^(oi|olá|ei|e aí|tudo bem|bom dia|boa tarde|boa noite|hello|hi)\b/i.test(q)) {
    return { type: 'search', confidence: 0.5, params: { isGreeting: 'true' } };
  }
  
  // ============================================================================
  // CLIENT/PROJECT SPECIFIC PATTERNS
  // ============================================================================
  
  // Pattern: "liste docs da [Cliente]", "mostre documentos do [Cliente]"
  const listDocsMatch = qClean.match(new RegExp(`(?:liste|mostre|traga|exiba)\\s*(?:os\\s+)?(?:docs?|documentos?|arquivos?)\\s+(?:da?o?s?)\\s*(${KNOWN_CLIENTS_REGEX})`, 'i'));
  if (listDocsMatch) {
    console.log('[knowledge-chat] Detected list docs for client:', listDocsMatch[1]);
    return { type: 'list_documents', confidence: 0.95, params: { clientFilter: listDocsMatch[1] } };
  }
  
  // Pattern: "docs da [Cliente]"
  const docsOfMatch = qClean.match(new RegExp(`(?:docs?|documentos?|arquivos?)\\s+(?:da?o?s?)\\s*(${KNOWN_CLIENTS_REGEX})`, 'i'));
  if (docsOfMatch) {
    console.log('[knowledge-chat] Detected docs of client:', docsOfMatch[1]);
    return { type: 'list_documents', confidence: 0.95, params: { clientFilter: docsOfMatch[1] } };
  }
  
  // Pattern: "quantos docs a [Cliente] tem"
  const clientCountPatterns = [
    // "Liste pra mim quantos documentos a Vale tem"
    new RegExp(`(?:liste|mostre|traga).*quantos?\\s+(?:docs?|documentos?|arquivos?)\\s+(?:a|o)\\s+(${KNOWN_CLIENTS_REGEX})\\s+tem`, 'i'),
    // "quantos documentos a Vale tem"
    new RegExp(`quantos?\\s+(?:docs?|documentos?|arquivos?)\\s+(?:a|o)\\s+(${KNOWN_CLIENTS_REGEX})\\s+tem`, 'i'),
    // "quantos docs da Vale"
    new RegExp(`quantos?\\s+(?:docs?|documentos?|arquivos?)\\s+(?:da?|do?)\\s+(${KNOWN_CLIENTS_REGEX})`, 'i'),
    // "[Cliente] tem quantos docs"
    new RegExp(`(?:^a?\\s*)?(${KNOWN_CLIENTS_REGEX})[\\s,]*tem\\s+quantos?`, 'i'),
    // "total de docs da [Cliente]"
    new RegExp(`total\\s+(?:de\\s+)?(?:docs?|documentos?|arquivos?)\\s+(?:da?|do?)\\s+(${KNOWN_CLIENTS_REGEX})`, 'i'),
    // "quantos a [Cliente] tem" (simplified)
    new RegExp(`quantos?\\s+(?:a|o)\\s+(${KNOWN_CLIENTS_REGEX})\\s+tem`, 'i'),
  ];
  
  for (const pattern of clientCountPatterns) {
    const match = q.match(pattern);
    if (match) {
      console.log('[knowledge-chat] Detected client count for:', match[1]);
      return { type: 'count', confidence: 0.95, params: { clientFilter: match[1] } };
    }
  }
  
  // ============================================================================
  // PROJECT LISTING PATTERNS
  // ============================================================================
  
  // "liste todos projetos", "todos os projetos", "mostre todos"
  if (/(?:liste|mostre|traga|exiba)\s+(?:todos?\s+)?(?:os\s+)?projetos?|todos?\s+(?:os\s+)?projetos?/i.test(q)) {
    return { type: 'list_projects', confidence: 0.95, params: { showAll: 'true' } };
  }
  
  // "quais são os projetos", "projetos disponíveis"
  if (/quais\s+(são\s+)?(os\s+)?projeto|projetos\s+(que\s+)?tem|projetos\s+disponíveis/i.test(q)) {
    return { type: 'list_projects', confidence: 0.95 };
  }
  
  // "quantos projetos temos" - return count
  if (/quantos?\s+(projetos?|clientes?)|(?:nós\s+)?temos\s+quantos?\s+projetos?/i.test(q)) {
    console.log('[knowledge-chat] Detected project count request');
    return { type: 'list_projects', confidence: 0.95, params: { countOnly: 'true' } };
  }
  
  // Follow-up: "tem mais?", "todos?", "só esses?"
  if (/^(?:somente|apenas|só)\s*\d+|^(?:tem|há)\s*mais|^(?:só|apenas)\s*(?:esses?|isso)|^todos$|^mais\s+projetos?/i.test(qClean)) {
    return { type: 'list_projects', confidence: 0.95, params: { showAll: 'true' } };
  }
  
  // ============================================================================
  // DOCUMENT COUNT PATTERNS
  // ============================================================================
  
  if (/quantos?\s+(?:documento|doc|arquivo)|contagem|total\s+de\s+(?:documento|doc)|número\s+de\s+(?:documento|doc)/i.test(q)) {
    return { type: 'count', confidence: 0.95 };
  }
  
  // ============================================================================
  // DOCUMENT LIST PATTERNS
  // ============================================================================
  
  if (/^liste|mostre.*doc|traga.*doc|quais doc|exiba.*arquivo|listar doc/i.test(q)) {
    return { type: 'list_documents', confidence: 0.9 };
  }
  
  // ============================================================================
  // READ DOCUMENT PATTERNS
  // ============================================================================
  
  if (/(?:leia|abra|conteúdo\s+d[eo])\s+(?:o\s+)?(?:documento|arquivo|doc)/i.test(q)) {
    return { type: 'read_document', confidence: 0.85 };
  }
  
  if (/resuma?\s+(?:o\s+)?(?:documento|arquivo|doc)\s+/i.test(q)) {
    return { type: 'read_document', confidence: 0.85 };
  }
  
  // ============================================================================
  // SEMANTIC SEARCH PATTERNS
  // ============================================================================
  
  if (/(falam?|mencionam?|tratam?|discutem?|abordam?|fale|conte|explique|insights?)\s+(sobre|de|a respeito)/i.test(q)) {
    return { type: 'search', confidence: 0.85 };
  }
  
  if (/(?:o\s+que\s+(?:você\s+)?sabe|me\s+(?:fale|conte|diga)|fale\s+sobre)/i.test(q)) {
    return { type: 'search', confidence: 0.85 };
  }
  
  // Default to search
  return { type: 'search', confidence: 0.7 };
}

// ============================================================================
// PARAMETER EXTRACTION
// ============================================================================

function extractDocumentName(query: string): string | null {
  const patterns = [
    /documento\s+["']?([^"']+\.(?:pdf|docx?|pptx?|xlsx?))["']?/i,
    /arquivo\s+["']?([^"']+)["']?/i,
    /(?:leia|abra|explique|resuma)\s+(?:o\s+)?["']?([^"'\n]+?)["']?(?:\s|$)/i,
  ];
  
  for (const pattern of patterns) {
    const match = query.match(pattern);
    if (match && match[1].length > 2) return match[1].trim();
  }
  return null;
}

function extractLimit(query: string): number {
  const match = query.match(/(?:liste|traga|mostre|top)\s+(\d+)/i);
  if (match) {
    return Math.min(Math.max(parseInt(match[1]), 1), 100);
  }
  return 20; // Default
}

// ============================================================================
// DATABASE OPERATIONS (Using Optimized Views)
// ============================================================================

/**
 * List projects using vw_project_catalog (pre-aggregated view)
 * Columns: project, client, doc_count, total_words, last_update
 */
async function executeListProjects(bakeryClient: any, limit: number): Promise<any[]> {
  console.log('[knowledge-chat] Querying vw_project_catalog (optimized view)');
  
  const { data, error } = await bakeryClient
    .from('vw_project_catalog')
    .select('project, client, doc_count, total_words, last_update')
    .order('doc_count', { ascending: false })
    .limit(limit);
  
  if (error) {
    console.error('[knowledge-chat] vw_project_catalog error:', error);
    // Fallback to stg_docs_embedded if view fails
    return executeListProjectsFallback(bakeryClient, limit);
  }
  
  console.log('[knowledge-chat] vw_project_catalog returned:', data?.length, 'projects');
  return data || [];
}

// Fallback function if view is unavailable
async function executeListProjectsFallback(bakeryClient: any, limit: number): Promise<any[]> {
  console.log('[knowledge-chat] Using fallback aggregation on stg_docs_embedded');
  
  const pageSize = 1000;
  const allDocs: any[] = [];
  let offset = 0;
  
  while (offset < 20000) {
    const { data, error } = await bakeryClient
      .from('stg_docs_embedded')
      .select('projeto_guess, cliente_guess')
      .range(offset, offset + pageSize - 1);
    
    if (error || !data?.length) break;
    allDocs.push(...data);
    if (data.length < pageSize) break;
    offset += pageSize;
  }
  
  const projectMap = new Map<string, { project: string; client: string; doc_count: number }>();
  
  for (const doc of allDocs) {
    const key = (doc.cliente_guess || doc.projeto_guess || '__unclassified__').trim();
    const existing = projectMap.get(key) || { 
      project: key === '__unclassified__' ? 'Documentos Gerais' : key, 
      client: doc.cliente_guess || '', 
      doc_count: 0 
    };
    existing.doc_count++;
    projectMap.set(key, existing);
  }
  
  return Array.from(projectMap.values())
    .sort((a, b) => b.doc_count - a.doc_count)
    .slice(0, limit);
}

/**
 * Count documents (optionally filtered by client)
 * Uses vw_project_catalog for client-specific counts, stg_docs_embedded for global
 */
async function executeCount(
  bakeryClient: any,
  clientFilter: string | null
): Promise<{ count: number; client: string | null }> {
  
  if (clientFilter) {
    // Use vw_project_catalog for client-specific count (faster)
    console.log('[knowledge-chat] Counting via vw_project_catalog for:', clientFilter);
    
    const { data, error } = await bakeryClient
      .from('vw_project_catalog')
      .select('doc_count')
      .or(`client.ilike.%${clientFilter}%,project.ilike.%${clientFilter}%`);
    
    if (!error && data?.length) {
      const totalCount = data.reduce((sum: number, row: any) => sum + (row.doc_count || 0), 0);
      console.log('[knowledge-chat] Client count result:', totalCount);
      return { count: totalCount, client: clientFilter };
    }
    console.log('[knowledge-chat] vw_project_catalog client lookup failed, using fallback');
  }
  
  // Global count or fallback
  console.log('[knowledge-chat] Counting via stg_docs_embedded');
  const { count, error } = await bakeryClient
    .from('stg_docs_embedded')
    .select('*', { count: 'exact', head: true })
    .ilike('cliente_guess', clientFilter ? `%${clientFilter}%` : '%');
  
  if (error) {
    console.error('[knowledge-chat] Count error:', error);
    return { count: 0, client: clientFilter };
  }
  
  return { count: count || 0, client: clientFilter };
}

/**
 * List documents using vw_project_documents (optimized view)
 * Columns: item_id, file_name, tipo_documento, cliente, projeto, word_count, created_at, data_formatada, ano, mes
 */
async function executeListDocuments(
  bakeryClient: any,
  clientFilter: string | null,
  limit: number
): Promise<any[]> {
  console.log('[knowledge-chat] Querying vw_project_documents for:', clientFilter || 'all');
  
  let query = bakeryClient
    .from('vw_project_documents')
    .select('item_id, file_name, tipo_documento, cliente, projeto, word_count, created_at, data_formatada')
    .order('created_at', { ascending: false })
    .limit(limit);
  
  if (clientFilter) {
    query = query.or(`cliente.ilike.%${clientFilter}%,projeto.ilike.%${clientFilter}%`);
  }
  
  const { data, error } = await query;
  
  if (error) {
    console.error('[knowledge-chat] vw_project_documents error:', error);
    // Fallback to stg_docs_embedded
    return executeListDocumentsFallback(bakeryClient, clientFilter, limit);
  }
  
  console.log('[knowledge-chat] vw_project_documents returned:', data?.length, 'documents');
  return data || [];
}

// Fallback if view is unavailable
async function executeListDocumentsFallback(
  bakeryClient: any,
  clientFilter: string | null,
  limit: number
): Promise<any[]> {
  let query = bakeryClient
    .from('stg_docs_embedded')
    .select('item_id, file_name, file_ext, tipo_documento, projeto_guess, cliente_guess, word_count')
    .order('file_name', { ascending: true })
    .limit(limit);
  
  if (clientFilter) {
    query = query.or(`cliente_guess.ilike.%${clientFilter}%,projeto_guess.ilike.%${clientFilter}%`);
  }
  
  const { data, error } = await query;
  if (error) throw error;
  
  return (data || []).map(d => ({
    ...d,
    cliente: d.cliente_guess,
    projeto: d.projeto_guess,
  }));
}

/**
 * Read document content (from stg_chunks_embedded)
 */
async function executeReadDocument(
  bakeryClient: any,
  documentName: string
): Promise<{ document: any; chunks: any[] } | null> {
  // Find document
  const { data: docs, error: docError } = await bakeryClient
    .from('vw_project_documents')
    .select('item_id, file_name, tipo_documento, projeto, cliente, word_count')
    .ilike('file_name', `%${documentName}%`)
    .limit(1);
  
  if (docError || !docs?.length) {
    console.log('[knowledge-chat] Document not found:', documentName);
    return null;
  }
  
  const doc = docs[0];
  
  // Get chunks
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

/**
 * Semantic/Hybrid search using stg_chunks_embedded + RPC
 */
async function executeHybridSearch(
  bakeryClient: any,
  query: string,
  openaiKey: string
): Promise<any[]> {
  console.log('[knowledge-chat] Starting hybrid search:', query.substring(0, 50));
  
  // Generate embedding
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
    throw new Error(`Embedding failed: ${embeddingResponse.status}`);
  }
  
  const embeddingData = await embeddingResponse.json();
  const embedding = embeddingData.data[0].embedding;
  
  // Try hybrid search
  try {
    const { data, error } = await bakeryClient.rpc('hybrid_search_chunks', {
      query_embedding: embedding,
      query_text: query,
      match_threshold: 0.20,
      match_count: 20,
    });
    
    if (!error && data?.length) {
      console.log('[knowledge-chat] Hybrid search returned:', data.length);
      return data;
    }
  } catch (e) {
    console.log('[knowledge-chat] Hybrid search failed, trying fallback');
  }
  
  // Fallback to vector search
  try {
    const { data, error } = await bakeryClient.rpc('match_bakery_chunks', {
      query_embedding: embedding,
      match_threshold: 0.20,
      match_count: 20,
    });
    
    if (!error && data?.length) {
      return data;
    }
  } catch (e) {
    console.log('[knowledge-chat] Vector search failed');
  }
  
  // Text search fallback
  const keywords = query.split(/\s+/).filter(w => w.length > 3).slice(0, 3).join(' ');
  const { data } = await bakeryClient
    .from('stg_chunks_embedded')
    .select('id, item_id, chunk_index, text_chunk, clean_text')
    .or(`text_chunk.ilike.%${keywords}%,clean_text.ilike.%${keywords}%`)
    .limit(20);
  
  return data || [];
}

// ============================================================================
// LLM RESPONSE GENERATION
// ============================================================================

async function generateResponse(
  openaiKey: string,
  userMessage: string,
  context: string,
  history: ChatMessage[]
): Promise<string> {
  const systemPrompt = `Você é um assistente da base de conhecimento "The Bakery".

## REGRAS ABSOLUTAS

### 1. USE APENAS O CONTEXTO FORNECIDO
- O CONTEXTO abaixo contém dados REAIS do banco
- Se houver uma lista, mostre ELA (não invente)
- Se houver uma contagem, use ESSE número

### 2. NUNCA INVENTE DADOS
- PROIBIDO inventar nomes de documentos ou projetos
- Se não tem a info, diga claramente

### 3. FORMATAÇÃO
- Responda em Português (Brasil)
- Use Markdown: listas, negrito
- Seja conciso

## CONTEXTO (DADOS REAIS)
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
    throw new Error(`OpenAI error: ${response.status}`);
  }

  const data = await response.json();
  return data.choices[0]?.message?.content || 'Não foi possível gerar uma resposta.';
}

// ============================================================================
// MAIN HANDLER
// ============================================================================

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const { message, history = [] } = await req.json();
    
    if (!message) {
      return new Response(
        JSON.stringify({ error: 'Message is required' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    console.log('[knowledge-chat] Message:', message.substring(0, 100));

    // Initialize clients
    const bakeryUrl = Deno.env.get('BAKERY_SUPABASE_URL');
    const bakeryKey = Deno.env.get('BAKERY_SUPABASE_SERVICE_KEY');
    const openaiKey = Deno.env.get('OPENAI_API_KEY');

    if (!bakeryUrl || !bakeryKey || !openaiKey) {
      throw new Error('Missing environment variables');
    }

    const bakeryClient = createClient(bakeryUrl, bakeryKey);

    // Detect intent
    const intent = detectIntent(message, history);
    console.log('[knowledge-chat] Intent:', intent.type, intent.params);

    // Extract parameters
    const clientFilter = intent.params?.clientFilter || null;
    const limit = intent.params?.showAll ? 100 : extractLimit(message);
    const documentName = extractDocumentName(message);

    let context = '';
    let sources: DocumentSource[] = [];

    // Execute based on intent
    switch (intent.type) {
      case 'count': {
        const result = await executeCount(bakeryClient, clientFilter);
        if (result.client) {
          context = `Total de documentos do cliente/projeto "${result.client}": **${result.count}**`;
        } else {
          context = `Total de documentos na base: **${result.count}**`;
        }
        break;
      }

      case 'list_documents': {
        const docs = await executeListDocuments(bakeryClient, clientFilter, limit);
        
        if (docs.length === 0) {
          context = clientFilter 
            ? `Nenhum documento encontrado para "${clientFilter}".`
            : 'Nenhum documento encontrado.';
        } else {
          const filterLabel = clientFilter || 'Base Completa';
          context = `## Documentos de "${filterLabel}" (${docs.length} encontrados):\n\n`;
          docs.forEach((doc, i) => {
            context += `${i + 1}. **${doc.file_name}**\n`;
            context += `   - Projeto: ${doc.projeto || 'N/A'}\n`;
            context += `   - Tipo: ${doc.tipo_documento || 'N/A'}\n`;
            context += `   - Data: ${doc.data_formatada || doc.created_at?.split('T')[0] || 'N/A'}\n\n`;
            sources.push({
              fileName: doc.file_name,
              project: doc.projeto || '',
              client: doc.cliente,
            });
          });
        }
        break;
      }

      case 'list_projects': {
        // For countOnly or showAll, fetch ALL projects
        const fetchLimit = (intent.params?.countOnly || intent.params?.showAll) ? 100 : limit;
        const projects = await executeListProjects(bakeryClient, fetchLimit);
        
        if (projects.length === 0) {
          context = 'Nenhum projeto encontrado.';
        } else if (intent.params?.countOnly) {
          // Return directly for accurate count
          let directResponse = `Temos **${projects.length} projetos** na base.\n\nTop 5 com mais documentos:\n`;
          projects.slice(0, 5).forEach((p, i) => {
            directResponse += `${i + 1}. **${p.project}** - ${p.doc_count} docs\n`;
          });
          return new Response(
            JSON.stringify({ response: directResponse, sources: [], intent: 'list_projects' }),
            { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          );
        } else if (intent.params?.showAll) {
          // Return directly without LLM for full list
          let directResponse = `A base tem **${projects.length} projetos**:\n\n`;
          projects.forEach((p, i) => {
            directResponse += `${i + 1}. **${p.project}** - ${p.doc_count} docs\n`;
          });
          return new Response(
            JSON.stringify({ response: directResponse, sources: [], intent: 'list_projects' }),
            { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          );
        } else {
          context = `## Projetos na Base (${projects.length} total):\n\n`;
          projects.slice(0, 10).forEach((p, i) => {
            context += `${i + 1}. **${p.project}** - ${p.doc_count} documentos\n`;
          });
          if (projects.length > 10) {
            context += `\n*Mostrando top 10. Diga "todos os projetos" para ver a lista completa.*`;
          }
        }
        break;
      }

      case 'read_document': {
        if (!documentName) {
          context = 'Especifique o nome do documento.';
        } else {
          const result = await executeReadDocument(bakeryClient, documentName);
          if (!result) {
            context = `Documento "${documentName}" não encontrado.`;
          } else {
            const { document, chunks } = result;
            const fullText = chunks.map(c => c.text_chunk || c.clean_text).join('\n\n');
            const truncated = fullText.length > 15000 ? fullText.substring(0, 15000) + '...' : fullText;
            
            context = `## ${document.file_name}\n`;
            context += `- Projeto: ${document.projeto || 'N/A'}\n`;
            context += `- Tipo: ${document.tipo_documento || 'N/A'}\n\n`;
            context += `### Conteúdo:\n${truncated}`;
            
            sources.push({
              fileName: document.file_name,
              project: document.projeto || '',
              client: document.cliente,
            });
          }
        }
        break;
      }

      case 'search':
      default: {
        if (intent.params?.isGreeting) {
          context = 'O usuário está cumprimentando. Responda de forma amigável.';
          break;
        }
        
        const results = await executeHybridSearch(bakeryClient, message, openaiKey);
        
        if (results.length === 0) {
          context = 'Não encontrei informações relevantes.';
        } else {
          const docMap = new Map<string, { doc: any; chunks: any[] }>();
          for (const r of results) {
            const key = r.item_id || r.id;
            if (!docMap.has(key)) docMap.set(key, { doc: r, chunks: [] });
            docMap.get(key)!.chunks.push(r);
          }
          
          context = `Encontrei ${results.length} trechos em ${docMap.size} documentos:\n\n`;
          
          let i = 1;
          for (const [, { doc, chunks }] of docMap) {
            if (i > 5) break;
            const docName = doc.file_name || `Documento ${i}`;
            context += `### ${docName}\n`;
            context += `Projeto: ${doc.projeto_guess || 'N/A'}\n\n`;
            
            chunks.slice(0, 2).forEach(c => {
              const text = (c.text_chunk || c.clean_text || '').substring(0, 400);
              context += `> ${text}...\n\n`;
            });
            
            sources.push({
              fileName: docName,
              project: doc.projeto_guess || '',
              similarity: doc.similarity,
            });
            i++;
          }
        }
        break;
      }
    }

    // Generate response
    const response = await generateResponse(openaiKey, message, context, history);

    return new Response(
      JSON.stringify({ response, sources, intent: intent.type }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );

  } catch (error) {
    console.error('[knowledge-chat] Error:', error);
    return new Response(
      JSON.stringify({ 
        error: error.message,
        response: 'Desculpe, ocorreu um erro. Tente novamente.'
      }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
