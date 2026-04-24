import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "https://brain.thebakery.com",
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

interface EnrichedChunk {
  id: string;
  item_id: string;
  chunk_index: number;
  text_chunk: string;
  clean_text?: string;
  word_count?: number;
  similarity?: number;
  // Enriched from parent document
  file_name?: string;
  cliente_guess?: string;
  projeto_guess?: string;
  tipo_documento?: string;
}

// ============================================================================
// KNOWN CLIENTS (Dynamic - loaded from DB on first use)
// ============================================================================

let cachedClients: string[] | null = null;

async function getKnownClients(bakeryClient: any): Promise<string[]> {
  if (cachedClients) return cachedClients;
  
  try {
    const { data, error } = await bakeryClient
      .from('vw_project_catalog')
      .select('client')
      .not('client', 'is', null)
      .order('doc_count', { ascending: false })
      .limit(200);
    
    if (!error && data?.length) {
      // Build a set of unique normalized client names
      const clientSet = new Set<string>();
      
      for (const d of data) {
        const rawName = d.client?.trim();
        if (!rawName || rawName.toLowerCase() === 'sem cliente' || rawName.length < 2) continue;
        
        // Add lowercase version for matching
        clientSet.add(rawName.toLowerCase());
        
        // Add common variations for special characters
        const normalized = rawName
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, ''); // Remove diacritics
        
        if (normalized !== rawName.toLowerCase()) {
          clientSet.add(normalized);
        }
      }
      
      cachedClients = Array.from(clientSet);
      console.log('[knowledge-chat] Loaded', cachedClients.length, 'client variations from DB');
      return cachedClients;
    }
  } catch (e) {
    console.log('[knowledge-chat] Failed to load clients from DB, using fallback:', e);
  }
  
  // Fallback to static list (expanded)
  cachedClients = [
    'natura', 'heineken', 'vale', 'suzano', 'nuclea', 'hbsa', 
    "l'oréal", 'loreal', "l'oreal", 'suvinil', 'holcim', 'foresea', 
    'ucb pharma', 'johnson', 'johnson & johnson', 'fleury', 'mondelez', 'mondelēz', 'renner', 
    'syngenta', 'neoenergia', 'nexa', 'tecnored', 'santander', 
    'ifood', 'unilever', 'oxiteno', 'grupo emtel', 'pepsico',
    'mercedes', 'volvo', 'telefonica', 'vivo', 'itau', 'itaú', 'bradesco',
    'ambev', 'coca-cola', 'nestle', 'nestlé', 'danone', 'bayer', 'kimberly',
    'reckitt', 'akzonobel', 'diageo', 'beam suntory', 'sebrae',
    'mrs logistica', 'mrs logística', 'mrs', 'bosch', 'porto seguro',
    'thyssenkrupp', 'servier', 'sanofi', 'opty', 'oncoclinicas', 'upl',
    'up brasil', 'globalbev', 'jacobs uk', 'ithra cs', 'pizolato'
  ];
  return cachedClients;
}

function buildClientsRegex(clients: string[]): string {
  return clients
    .map(c => c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join('|');
}

// ============================================================================
// INTENT DETECTION (Heuristic - No LLM)
// ============================================================================

function detectIntent(query: string, history: ChatMessage[] = [], clientsRegex: string): Intent {
  const q = query.toLowerCase().trim();
  const qClean = q.replace(/[?!.,]+$/, '').trim();
  
  // Greeting patterns
  if (/^(oi|olá|ei|e aí|tudo bem|bom dia|boa tarde|boa noite|hello|hi)\b/i.test(q)) {
    return { type: 'search', confidence: 0.5, params: { isGreeting: 'true' } };
  }
  
  // ============================================================================
  // TEMPORAL QUERIES - último, mais recente, primeiro documento
  // ============================================================================
  
  // Pattern: "último documento", "documento mais recente", "primeiro documento de 2025"
  const temporalPatterns = [
    /(?:qual|identifi[cq]ue?|ache?|encontre?|mostre?)?\s*(?:o\s+)?(?:último|mais\s+recente|primeiro)\s+(?:documento|doc|arquivo)/i,
    /(?:documento|doc|arquivo)\s+(?:mais\s+)?(?:recente|antigo|último|primeiro)/i,
    /(?:último|primeiro)\s+(?:documento|doc|arquivo)\s+(?:de\s+)?(\d{4})/i,
  ];
  
  for (const pattern of temporalPatterns) {
    if (pattern.test(q)) {
      console.log('[knowledge-chat] Detected temporal document query');
      // Check if there's a year filter
      const yearMatch = q.match(/(?:de|em|do ano|ano)\s*(\d{4})/i);
      const yearFilter = yearMatch ? yearMatch[1] : null;
      
      // Check for "último" vs "primeiro"
      const isLatest = /último|recente/i.test(q);
      
      return { 
        type: 'list_documents', 
        confidence: 0.95, 
        params: { 
          temporal: isLatest ? 'latest' : 'oldest',
          yearFilter: (yearFilter || undefined) as string,
          limit: '10' // Get top 10 to find the right one
        } 
      };
    }
  }
  
  // ============================================================================
  // CLIENT/PROJECT SPECIFIC PATTERNS
  // ============================================================================
  
  // Pattern: "liste docs da [Cliente]", "mostre documentos do [Cliente]"
  const listDocsMatch = qClean.match(new RegExp(`(?:liste|mostre|traga|exiba)\\s*(?:os\\s+)?(?:docs?|documentos?|arquivos?)\\s+(?:da?o?s?)\\s*(${clientsRegex})`, 'i'));
  if (listDocsMatch) {
    console.log('[knowledge-chat] Detected list docs for client:', listDocsMatch[1]);
    return { type: 'list_documents', confidence: 0.95, params: { clientFilter: listDocsMatch[1] } };
  }
  
  // Pattern: "docs da [Cliente]"
  const docsOfMatch = qClean.match(new RegExp(`(?:docs?|documentos?|arquivos?)\\s+(?:da?o?s?)\\s*(${clientsRegex})`, 'i'));
  if (docsOfMatch) {
    console.log('[knowledge-chat] Detected docs of client:', docsOfMatch[1]);
    return { type: 'list_documents', confidence: 0.95, params: { clientFilter: docsOfMatch[1] } };
  }
  
  // Pattern: "quantos docs a [Cliente] tem" or referential "quantos desses são da [Cliente]"
  const clientCountPatterns = [
    // Pattern: "quantos documentos são do projeto vale" - MUST BE FIRST (most specific)
    new RegExp(`quantos?\\s+(?:docs?|documentos?|arquivos?)\\s+(?:são|é|tem|pertencem?)\\s+(?:da?|do?|à|ao?)\\s*(?:projeto|cliente)?\\s*(${clientsRegex})`, 'i'),
    // Direct patterns
    new RegExp(`(?:liste|mostre|traga).*quantos?\\s+(?:docs?|documentos?|arquivos?)\\s+(?:a|o)\\s+(${clientsRegex})\\s+tem`, 'i'),
    new RegExp(`quantos?\\s+(?:docs?|documentos?|arquivos?)\\s+(?:a|o)\\s+(${clientsRegex})\\s+tem`, 'i'),
    new RegExp(`quantos?\\s+(?:docs?|documentos?|arquivos?)\\s+(?:da?|do?)\\s*(?:projeto|cliente)?\\s*(${clientsRegex})`, 'i'),
    new RegExp(`(?:^a?\\s*)?(${clientsRegex})[\\s,]*tem\\s+quantos?`, 'i'),
    new RegExp(`total\\s+(?:de\\s+)?(?:docs?|documentos?|arquivos?)\\s+(?:da?|do?)\\s*(${clientsRegex})`, 'i'),
    new RegExp(`quantos?\\s+(?:a|o)\\s+(${clientsRegex})\\s+tem`, 'i'),
    // Referential patterns (using pronouns like "desses", "esses", "deles")
    new RegExp(`quantos?\\s+(?:desses?|esses?|deles?|delas?)\\s+(?:são|é|tem|pertencem?)\\s+(?:da?|do?|à|ao?)\\s*(?:projeto|cliente)?\\s*(${clientsRegex})`, 'i'),
    new RegExp(`quantos?\\s+(?:desses?|esses?|deles?|delas?)\\s+(?:são|é|tem|pertencem?)\\s+(?:da?|do?|à|ao?)\\s*(${clientsRegex})`, 'i'),
    new RegExp(`quantos?\\s+(?:da?|do?|à|ao?)\\s*(?:projeto|cliente)?\\s*(${clientsRegex})`, 'i'),
    new RegExp(`(?:da?|do?)\\s*(?:projeto|cliente)?\\s*(${clientsRegex})\\s+(?:tem|são|possui)\\s+quantos?`, 'i'),
    // Simple: "e da vale?", "da natura?", "do projeto X?"
    new RegExp(`^(?:e\\s+)?(?:da?|do?|à|ao?)\\s*(?:projeto|cliente)?\\s*(${clientsRegex})\\??$`, 'i'),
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
  
  if (/(?:liste|mostre|traga|exiba)\s+(?:todos?\s+)?(?:os\s+)?projetos?|todos?\s+(?:os\s+)?projetos?/i.test(q)) {
    return { type: 'list_projects', confidence: 0.95, params: { showAll: 'true' } };
  }
  
  if (/quais\s+(são\s+)?(os\s+)?projeto|projetos\s+(que\s+)?tem|projetos\s+disponíveis/i.test(q)) {
    return { type: 'list_projects', confidence: 0.95 };
  }
  
  if (/quantos?\s+(projetos?|clientes?)|(?:nós\s+)?temos\s+quantos?\s+projetos?/i.test(q)) {
    return { type: 'list_projects', confidence: 0.95, params: { countOnly: 'true' } };
  }
  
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
  // SEMANTIC SEARCH PATTERNS - Must come BEFORE simple list patterns!
  // These patterns indicate the user wants content-based filtering, not just listing
  // ============================================================================
  
  // Detect content filter: "que falam sobre X", "sobre Y", "relacionados a Z"
  const hasContentFilter = /(?:que\s+)?(?:falam?|mencionam?|tratam?|discutem?|abordam?|contenham?|relacionad[oa]s?|sobre|a respeito de|referente[s]?\s+a)/i.test(q);
  
  if (hasContentFilter) {
    console.log('[knowledge-chat] Detected content filter in query, using semantic search');
    return { type: 'search', confidence: 0.95 };
  }
  
  if (/(fale|conte|explique|insights?|análise)\s+(sobre|de|a respeito)/i.test(q)) {
    return { type: 'search', confidence: 0.85 };
  }
  
  if (/(?:o\s+que\s+(?:você\s+)?sabe|me\s+(?:fale|conte|diga)|fale\s+sobre)/i.test(q)) {
    return { type: 'search', confidence: 0.85 };
  }
  
  // ============================================================================
  // DOCUMENT LIST PATTERNS - Only for simple listing without content filters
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
    // SEM LIMITE ARTIFICIAL - retorna exatamente o que o usuário pediu
    return Math.max(parseInt(match[1]), 1);
  }
  return 50; // Default mais generoso
}

// ============================================================================
// DATABASE OPERATIONS (Using Optimized Views)
// ============================================================================

async function executeListProjects(bakeryClient: any, limit: number): Promise<any[]> {
  console.log('[knowledge-chat] Querying vw_project_catalog (optimized view)');
  
  const { data, error } = await bakeryClient
    .from('vw_project_catalog')
    .select('project, client, doc_count, total_words, last_update')
    .order('doc_count', { ascending: false })
    .limit(limit);
  
  if (error) {
    console.error('[knowledge-chat] vw_project_catalog error:', error);
    return executeListProjectsFallback(bakeryClient, limit);
  }
  
  console.log('[knowledge-chat] vw_project_catalog returned:', data?.length, 'projects');
  return data || [];
}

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

async function executeCount(
  bakeryClient: any,
  clientFilter: string | null
): Promise<{ count: number; client: string | null }> {
  
  if (clientFilter) {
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

async function executeListDocuments(
  bakeryClient: any,
  clientFilter: string | null,
  limit: number,
  temporalOrder: 'latest' | 'oldest' | null = null,
  yearFilter: string | null = null
): Promise<any[]> {
  console.log('[knowledge-chat] Querying vw_project_documents for:', clientFilter || 'all', 
    '| temporal:', temporalOrder, '| year:', yearFilter);
  
  // Determine sort order based on temporal query
  const ascending = temporalOrder === 'oldest';
  
  let query = bakeryClient
    .from('vw_project_documents')
    .select('item_id, file_name, tipo_documento, cliente, projeto, word_count, created_at, data_formatada')
    .order('created_at', { ascending })
    .limit(limit);
  
  if (clientFilter) {
    query = query.or(`cliente.ilike.%${clientFilter}%,projeto.ilike.%${clientFilter}%`);
  }
  
  // Add year filter if specified
  if (yearFilter) {
    // Filter by created_at year or file_name containing year
    query = query.or(`file_name.ilike.%${yearFilter}%,data_formatada.ilike.%${yearFilter}%`);
  }
  
  const { data, error } = await query;
  
  if (error) {
    console.error('[knowledge-chat] vw_project_documents error:', error);
    return executeListDocumentsFallback(bakeryClient, clientFilter, limit, temporalOrder, yearFilter);
  }
  
  console.log('[knowledge-chat] vw_project_documents returned:', data?.length, 'documents');
  
  // If temporal query and we have data, try to parse dates from file names for better sorting
  if (temporalOrder && data?.length) {
    return sortByParsedDate(data, temporalOrder === 'oldest');
  }
  
  return data || [];
}

// Helper function to parse dates from file names and sort accurately
function sortByParsedDate(docs: any[], ascending: boolean): any[] {
  const parseDateFromFileName = (fileName: string): Date | null => {
    // Try various date patterns in file names
    
    // Pattern: YYYY-MM-DD (ISO format in file name)
    const isoMatch = fileName.match(/(\d{4})-(\d{2})-(\d{2})/);
    if (isoMatch) {
      return new Date(parseInt(isoMatch[1]), parseInt(isoMatch[2]) - 1, parseInt(isoMatch[3]));
    }
    
    // Pattern: DD.MM.YY or DD.MM.YYYY (European format)
    const euroMatch = fileName.match(/(\d{1,2})\.(\d{1,2})\.(\d{2,4})/);
    if (euroMatch) {
      let year = parseInt(euroMatch[3]);
      if (year < 100) year += 2000; // Convert YY to YYYY
      return new Date(year, parseInt(euroMatch[2]) - 1, parseInt(euroMatch[1]));
    }
    
    // Pattern: DD-MM-YYYY or DD/MM/YYYY
    const brMatch = fileName.match(/(\d{1,2})[-\/](\d{1,2})[-\/](\d{4})/);
    if (brMatch) {
      return new Date(parseInt(brMatch[3]), parseInt(brMatch[2]) - 1, parseInt(brMatch[1]));
    }
    
    // Pattern: YYYYMMDD
    const compactMatch = fileName.match(/(\d{4})(\d{2})(\d{2})/);
    if (compactMatch) {
      return new Date(parseInt(compactMatch[1]), parseInt(compactMatch[2]) - 1, parseInt(compactMatch[3]));
    }
    
    return null;
  };
  
  // Parse dates and add to docs
  const docsWithDates = docs.map(doc => {
    const parsedDate = parseDateFromFileName(doc.file_name || '');
    const createdAt = doc.created_at ? new Date(doc.created_at) : null;
    
    // Use parsed date from filename if available, otherwise use created_at
    const effectiveDate = parsedDate || createdAt || new Date(0);
    
    return {
      ...doc,
      _parsedDate: effectiveDate,
      _dateSource: parsedDate ? 'filename' : 'created_at'
    };
  });
  
  // Sort by parsed date
  docsWithDates.sort((a, b) => {
    const diff = a._parsedDate.getTime() - b._parsedDate.getTime();
    return ascending ? diff : -diff;
  });
  
  console.log('[knowledge-chat] Sorted by parsed date. Top result:', 
    docsWithDates[0]?.file_name, 
    '| Date:', docsWithDates[0]?._parsedDate?.toISOString()
  );
  
  return docsWithDates;
}

async function executeListDocumentsFallback(
  bakeryClient: any,
  clientFilter: string | null,
  limit: number,
  temporalOrder: 'latest' | 'oldest' | null = null,
  yearFilter: string | null = null
): Promise<any[]> {
  let query = bakeryClient
    .from('stg_docs_embedded')
    .select('item_id, file_name, file_ext, tipo_documento, projeto_guess, cliente_guess, word_count')
    .order('file_name', { ascending: temporalOrder !== 'latest' })
    .limit(limit);
  
  if (clientFilter) {
    query = query.or(`cliente_guess.ilike.%${clientFilter}%,projeto_guess.ilike.%${clientFilter}%`);
  }
  
  if (yearFilter) {
    query = query.ilike('file_name', `%${yearFilter}%`);
  }
  
  const { data, error } = await query;
  if (error) throw error;
  
  const docs = (data || []).map((d: any) => ({
    ...d,
    cliente: d.cliente_guess,
    projeto: d.projeto_guess,
  }));
  
  // Apply parsed date sorting if temporal query
  if (temporalOrder && docs.length) {
    return sortByParsedDate(docs, temporalOrder === 'oldest');
  }
  
  return docs;
}

async function executeReadDocument(
  bakeryClient: any,
  documentName: string
): Promise<{ document: any; chunks: any[] } | null> {
  const { data: docs, error: docError } = await bakeryClient
    .from('vw_project_documents')
    .select('item_id, file_name, tipo_documento, projeto, cliente, word_count')
    .ilike('file_name', `%${documentName}%`)
    .limit(1);
  
  if (docError || !docs?.length) {
    // Fallback to stg_docs_embedded
    const { data: fallbackDocs, error: fallbackError } = await bakeryClient
      .from('stg_docs_embedded')
      .select('item_id, file_name, tipo_documento, projeto_guess, cliente_guess, word_count')
      .ilike('file_name', `%${documentName}%`)
      .limit(1);
    
    if (fallbackError || !fallbackDocs?.length) {
      console.log('[knowledge-chat] Document not found:', documentName);
      return null;
    }
    
    const doc = {
      ...fallbackDocs[0],
      projeto: fallbackDocs[0].projeto_guess,
      cliente: fallbackDocs[0].cliente_guess,
    };
    
    const { data: chunks } = await bakeryClient
      .from('stg_chunks_embedded')
      .select('chunk_index, text_chunk, clean_text, word_count')
      .eq('item_id', doc.item_id)
      .order('chunk_index', { ascending: true });
    
    return { document: doc, chunks: chunks || [] };
  }
  
  const doc = docs[0];
  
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

// ============================================================================
// HYBRID SEARCH WITH PROJECT FILTER (Using hybrid_search_by_project)
// ============================================================================

async function executeHybridSearch(
  bakeryClient: any,
  query: string,
  openaiKey: string,
  projectFilter: string | null = null
): Promise<EnrichedChunk[]> {
  console.log('[knowledge-chat] Starting hybrid search:', query.substring(0, 50), 'Project filter:', projectFilter);
  
  // Step 1: Generate embedding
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
  
  let rawChunks: any[] = [];
  
  // Step 2: Try new hybrid_search_by_project if project filter is set
  if (projectFilter) {
    try {
      console.log('[knowledge-chat] Using hybrid_search_by_project with filter:', projectFilter);
      const { data, error } = await bakeryClient.rpc('hybrid_search_by_project', {
        query_embedding: embedding,
        query_text: query,
        project_filter: projectFilter,
        client_filter: null, // Can add client filter separately if needed
        // Aumentado para capturar mais contexto em projetos grandes
        match_threshold: 0.18,
        match_count: 50,
        k_constant: 60,
      });
      
      if (!error && data?.length) {
        console.log('[knowledge-chat] hybrid_search_by_project returned:', data.length, 'chunks');
        // Map the response to our expected format
        rawChunks = data.map((chunk: any) => ({
          id: chunk.chunk_id,
          item_id: chunk.item_id,
          chunk_index: chunk.chunk_index,
          text_chunk: chunk.text_chunk,
          clean_text: chunk.clean_text,
          content: chunk.content,
          word_count: chunk.word_count,
          similarity: chunk.rrf_score || chunk.vector_similarity,
          file_name: chunk.doc_title,
          cliente_guess: chunk.client_name,
          projeto_guess: chunk.project_name,
          tipo_documento: chunk.doc_type,
        }));
      } else if (error) {
        console.log('[knowledge-chat] hybrid_search_by_project error:', error.message);
      }
    } catch (e) {
      console.log('[knowledge-chat] hybrid_search_by_project failed:', e);
    }
  }
  
  // Track if we need to search with project-specific filtering
  let needsProjectFiltering = projectFilter && rawChunks.length === 0;
  
  // Step 3: If project filter failed, try direct text search on project documents FIRST
  if (needsProjectFiltering) {
    console.log('[knowledge-chat] Trying direct text search for project:', projectFilter);
    try {
      // First get all item_ids for this project
      const { data: projectDocs } = await bakeryClient
        .from('stg_docs_embedded')
        .select('item_id')
        .or(`projeto_guess.ilike.%${projectFilter}%,cliente_guess.ilike.%${projectFilter}%`);
      
      if (projectDocs?.length) {
        const projectItemIds = projectDocs.map((d: any) => d.item_id);
        console.log('[knowledge-chat] Found', projectItemIds.length, 'docs for project filter');
        
        // Now search chunks from these documents
        const keywords = query.split(/\s+/).filter(w => w.length > 3).slice(0, 5);
        const searchTerm = keywords.join(' | ');
        
        // Try text search within project documents
        const { data: projectChunks, error: chunkErr } = await bakeryClient
          .from('stg_chunks_embedded')
          .select('id, item_id, chunk_index, text_chunk, clean_text, word_count')
          .in('item_id', projectItemIds.slice(0, 100))
          .limit(50);
        
        if (!chunkErr && projectChunks?.length) {
          console.log('[knowledge-chat] Direct project chunks returned:', projectChunks.length);
          rawChunks = projectChunks;
          needsProjectFiltering = false; // Already filtered
        }
      }
    } catch (e) {
      console.log('[knowledge-chat] Direct project search failed:', e);
    }
  }
  
  // Step 4: Fallback to standard hybrid search if still empty
  if (rawChunks.length === 0) {
    try {
      const { data, error } = await bakeryClient.rpc('hybrid_search_chunks', {
        query_embedding: embedding,
        query_text: query,
        match_threshold: 0.18,
        match_count: 50,
      });
      
      if (!error && data?.length) {
        console.log('[knowledge-chat] hybrid_search_chunks returned:', data.length);
        rawChunks = data;
      }
    } catch (e) {
      console.log('[knowledge-chat] Hybrid search failed, trying vector search');
    }
  }
  
  // Step 5: Fallback to vector search
  if (rawChunks.length === 0) {
    try {
      const { data, error } = await bakeryClient.rpc('match_bakery_chunks', {
        query_embedding: embedding,
        match_threshold: 0.18,
        match_count: 50,
      });
      
      if (!error && data?.length) {
        console.log('[knowledge-chat] Vector search returned:', data.length);
        rawChunks = data;
      }
    } catch (e) {
      console.log('[knowledge-chat] Vector search failed');
    }
  }
  
  // Step 6: Final fallback - direct query with text filter
  if (rawChunks.length === 0) {
    const keywords = query.split(/\s+/).filter(w => w.length > 3).slice(0, 3);
    if (keywords.length > 0) {
      const searchTerm = keywords.join(' ');
      let dbQuery = bakeryClient
        .from('stg_chunks_embedded')
        .select('id, item_id, chunk_index, text_chunk, clean_text, word_count')
        .or(`text_chunk.ilike.%${searchTerm}%,clean_text.ilike.%${searchTerm}%`)
        .limit(30);
      
      const { data } = await dbQuery;
      
      if (data?.length) {
        console.log('[knowledge-chat] Text search returned:', data.length);
        rawChunks = data;
      }
    }
  }
  
  if (rawChunks.length === 0) {
    console.log('[knowledge-chat] No chunks found for query');
    return [];
  }
  
  // Step 6: Enrich chunks with parent document metadata (if not already enriched)
  const needsEnrichment = !rawChunks[0].file_name;
  
  if (needsEnrichment) {
    const uniqueItemIds = [...new Set(rawChunks.map(c => c.item_id))];
    console.log('[knowledge-chat] Enriching', rawChunks.length, 'chunks from', uniqueItemIds.length, 'documents');
    
    // Fetch parent document metadata
    const { data: parentDocs, error: parentError } = await bakeryClient
      .from('stg_docs_embedded')
      .select('item_id, file_name, cliente_guess, projeto_guess, tipo_documento')
      .in('item_id', uniqueItemIds);
    
    if (parentError) {
      console.error('[knowledge-chat] Parent docs fetch error:', parentError);
    }
    
    // Create lookup map
    const docMetadataMap = new Map<string, any>();
    if (parentDocs) {
      for (const doc of parentDocs) {
        docMetadataMap.set(doc.item_id, doc);
      }
    }
    
    // Enrich chunks
    const enrichedChunks: EnrichedChunk[] = rawChunks.map(chunk => {
      const parentMeta = docMetadataMap.get(chunk.item_id) || {};
      return {
        id: chunk.id,
        item_id: chunk.item_id,
        chunk_index: chunk.chunk_index,
        text_chunk: chunk.text_chunk,
        clean_text: chunk.clean_text,
        word_count: chunk.word_count,
        similarity: chunk.similarity || chunk.vector_similarity || chunk.rrf_score,
        file_name: parentMeta.file_name || `Documento ${chunk.item_id?.substring(0, 8)}`,
        cliente_guess: parentMeta.cliente_guess || '',
        projeto_guess: parentMeta.projeto_guess || '',
        tipo_documento: parentMeta.tipo_documento || '',
      };
    });
    
    let filtered = enrichedChunks;
    // If we had a filter but fell back to global search, enforce the filter client-side
    if (projectFilter && needsProjectFiltering !== false) {
      const pf = projectFilter.toLowerCase();
      filtered = enrichedChunks.filter(c =>
        (c.projeto_guess || '').toLowerCase().includes(pf) ||
        (c.cliente_guess || '').toLowerCase().includes(pf)
      );
      
      // If filtering returns nothing, log and return what we have from project search
      if (filtered.length === 0) {
        console.log('[knowledge-chat] Client-side filter returned 0 results, using all enriched chunks');
        // Keep all chunks - the earlier steps already tried to get project-specific data
        filtered = enrichedChunks;
      }
    }

    console.log('[knowledge-chat] Returning', filtered.length, 'enriched chunks');
    return filtered
      .sort((a, b) => (b.similarity || 0) - (a.similarity || 0))
      .slice(0, 50); // Aumentado para mais contexto
  }
  
  // Already enriched from hybrid_search_by_project
  let enriched = rawChunks as EnrichedChunk[];
  if (projectFilter) {
    const pf = projectFilter.toLowerCase();
    const filtered = enriched.filter(c =>
      (c.projeto_guess || '').toLowerCase().includes(pf) ||
      (c.cliente_guess || '').toLowerCase().includes(pf)
    );
    // Only use filtered if we actually got results
    if (filtered.length > 0) {
      enriched = filtered;
    } else {
      console.log('[knowledge-chat] Project filter matched 0 chunks, using all enriched data');
    }
  }

  console.log('[knowledge-chat] Returning', enriched.length, 'enriched chunks (already enriched)');
  return enriched
    .sort((a: EnrichedChunk, b: EnrichedChunk) => (b.similarity || 0) - (a.similarity || 0))
    .slice(0, 50); // Aumentado para mais contexto
}

async function getProjectDocCount(bakeryClient: any, projectOrClient: string): Promise<number | null> {
  const { data, error } = await bakeryClient
    .from('vw_project_catalog')
    .select('doc_count')
    .or(`project.ilike.%${projectOrClient}%,client.ilike.%${projectOrClient}%`);

  if (error || !data?.length) return null;
  return data.reduce((sum: number, row: any) => sum + (row.doc_count || 0), 0);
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

### 3. DATAS E ORDENAÇÃO TEMPORAL
- Quando o usuário perguntar sobre "último", "mais recente", "primeiro", compare AS DATAS REAIS
- Formatos de data comuns nos nomes de arquivos:
  - "21.03.25" = 21 de março de 2025
  - "2025-02-11" = 11 de fevereiro de 2025
  - "YYYY-MM-DD" = ano-mês-dia (formato ISO)
  - "DD.MM.YY" = dia.mês.ano (formato brasileiro)
- Para identificar o documento MAIS RECENTE: compare o ANO, depois o MÊS, depois o DIA
- Exemplo: "21.03.25" (março) é MAIS RECENTE que "2025-02-11" (fevereiro)
- Se houver campo "Data" na listagem, use esse valor para comparação

### 4. FORMATAÇÃO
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
    const { 
      message, 
      history = [], 
      projectFilter = null,
      documentIds = null,  // NEW: Array of specific item_ids to search within
      documentNames = null // NEW: Array of document names for context
    } = await req.json();
    
    if (!message) {
      return new Response(
        JSON.stringify({ error: 'Message is required' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const hasDocumentFocus = documentIds && Array.isArray(documentIds) && documentIds.length > 0;
    console.log('[knowledge-chat] Message:', message.substring(0, 100), '| Project Filter:', projectFilter, '| Document IDs:', hasDocumentFocus ? documentIds.length : 0);

    // Initialize clients
    const bakeryUrl = Deno.env.get('BAKERY_SUPABASE_URL');
    const bakeryKey = Deno.env.get('BAKERY_SUPABASE_SERVICE_KEY');
    const openaiKey = Deno.env.get('OPENAI_API_KEY');

    if (!bakeryUrl || !bakeryKey || !openaiKey) {
      throw new Error('Missing environment variables');
    }

    const bakeryClient = createClient(bakeryUrl, bakeryKey);

    // =====================================================================
    // FOCUSED DOCUMENT SEARCH - When user selects specific documents
    // =====================================================================
    if (hasDocumentFocus) {
      console.log('[knowledge-chat] Using FOCUSED DOCUMENT SEARCH for', documentIds.length, 'documents');
      
      // Fetch all chunks from the selected documents
      const { data: focusedChunks, error: focusedError } = await bakeryClient
        .from('stg_chunks_embedded')
        .select('id, item_id, chunk_index, text_chunk, clean_text, word_count')
        .in('item_id', documentIds)
        .order('item_id')
        .order('chunk_index');
      
      if (focusedError) {
        console.error('[knowledge-chat] Focused chunks fetch error:', focusedError);
        throw new Error('Failed to fetch document content');
      }
      
      console.log('[knowledge-chat] Fetched', focusedChunks?.length || 0, 'chunks from selected documents');
      
      // Enrich with document metadata
      const { data: parentDocs } = await bakeryClient
        .from('stg_docs_embedded')
        .select('item_id, file_name, cliente_guess, projeto_guess, tipo_documento')
        .in('item_id', documentIds);
      
      const docMetaMap = new Map<string, any>();
      if (parentDocs) {
        for (const doc of parentDocs) {
          docMetaMap.set(doc.item_id, doc);
        }
      }
      
      // Build comprehensive context from selected documents
      let documentContext = `## DOCUMENTOS SELECIONADOS PELO USUÁRIO (${documentIds.length} documentos)\n\n`;
      
      // Group chunks by document
      const chunksByDoc = new Map<string, any[]>();
      for (const chunk of focusedChunks || []) {
        if (!chunksByDoc.has(chunk.item_id)) {
          chunksByDoc.set(chunk.item_id, []);
        }
        chunksByDoc.get(chunk.item_id)!.push(chunk);
      }
      
      // Build context per document
      const docSources: DocumentSource[] = [];
      for (const [itemId, chunks] of chunksByDoc) {
        const meta = docMetaMap.get(itemId);
        const fileName = meta?.file_name || `Documento ${itemId.substring(0, 8)}`;
        const project = meta?.projeto_guess || '';
        const client = meta?.cliente_guess || '';
        
        documentContext += `### Documento: "${fileName}"\n`;
        if (project) documentContext += `Projeto: ${project}\n`;
        if (client) documentContext += `Cliente: ${client}\n`;
        documentContext += `\n`;
        
        // Add chunk content
        for (const chunk of chunks) {
          const text = chunk.clean_text || chunk.text_chunk || '';
          if (text.trim()) {
            documentContext += text + '\n\n';
          }
        }
        documentContext += '---\n\n';
        
        docSources.push({ fileName, project, client });
      }
      
      // Generate response using LLM
      const response = await generateResponse(openaiKey, message, documentContext, history);
      
      return new Response(
        JSON.stringify({ 
          response, 
          sources: docSources, 
          intent: 'focused_search',
          documentsUsed: documentIds.length
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }
    // =====================================================================
    // END FOCUSED DOCUMENT SEARCH
    // =====================================================================

    // Load clients dynamically
    const knownClients = await getKnownClients(bakeryClient);
    const clientsRegex = buildClientsRegex(knownClients);

    // Detect intent
    const intent = detectIntent(message, history, clientsRegex);
    console.log('[knowledge-chat] Intent:', intent.type, intent.params);

    // Extract parameters - use projectFilter from request if no client filter detected
    const clientFilter = intent.params?.clientFilter || projectFilter || null;
    const limit = extractLimit(message); // Sem limite artificial
    const documentName = extractDocumentName(message);

    // ==========================================================================
    // META FOLLOW-UPS (avoid LLM + avoid contradictory answers)
    // ==========================================================================
    const msgLower = message.toLowerCase();
    const isAskingSearchScope = /pesquisou\s+em\s+quantos\s+documentos|em\s+quantos\s+documentos\s+você\s+pesquisou/i.test(msgLower);
    if (isAskingSearchScope && clientFilter) {
      const docCount = await getProjectDocCount(bakeryClient, clientFilter);
      const directResponse = docCount
        ? `Usei o filtro **${clientFilter}** e o inventário desse recorte tem **${docCount} documentos**.\n\nNa resposta anterior eu trouxe apenas os **documentos mais relevantes** (busca híbrida), não uma varredura exaustiva de todos.`
        : `Usei o filtro **${clientFilter}**. Eu retorno os **documentos mais relevantes** (busca híbrida), não uma varredura exaustiva.`;

      return new Response(
        JSON.stringify({ response: directResponse, sources: [], intent: 'meta_scope' }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const isConfirmingExhaustive = /(somente|só).*(certeza|confirm|mesmo)|pesquise\s+novamente/i.test(msgLower);
    if (isConfirmingExhaustive && clientFilter) {
      const docCount = await getProjectDocCount(bakeryClient, clientFilter);
      const directResponse = `A busca que eu faço aqui é **por relevância** (RAG/busca híbrida) — então ela pode trazer *os mais prováveis* sem garantir que seja **exaustivo**.\n\n${docCount ? `O inventário do filtro **${clientFilter}** tem **${docCount} documentos**.` : `Filtro atual: **${clientFilter}**.`}\n\nSe você quiser uma saída determinística, peça: **"Liste os documentos do projeto ${clientFilter}"** (aí eu trago a lista do inventário) e depois você pode me pedir para **abrir** um documento específico.`;

      return new Response(
        JSON.stringify({ response: directResponse, sources: [], intent: 'meta_confirm' }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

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
        // Extract temporal parameters
        const temporalOrder = intent.params?.temporal as 'latest' | 'oldest' | null || null;
        const yearFilter = intent.params?.yearFilter || null;
        const docLimit = intent.params?.limit ? parseInt(intent.params.limit) : limit;
        
        const docs = await executeListDocuments(bakeryClient, clientFilter, docLimit, temporalOrder, yearFilter);
        
        if (docs.length === 0) {
          context = clientFilter 
            ? `Nenhum documento encontrado para "${clientFilter}".`
            : 'Nenhum documento encontrado.';
        } else {
          const filterLabel = clientFilter || 'Base Completa';
          const temporalLabel = temporalOrder === 'latest' ? ' (mais recentes primeiro)' : 
                                temporalOrder === 'oldest' ? ' (mais antigos primeiro)' : '';
          const yearLabel = yearFilter ? ` de ${yearFilter}` : '';
          
          context = `## Documentos de "${filterLabel}"${yearLabel}${temporalLabel} (${docs.length} encontrados):\n\n`;
          
          // For temporal queries, highlight the parsed date
          docs.forEach((doc, i) => {
            const dateInfo = doc._parsedDate 
              ? `**${doc._parsedDate.toLocaleDateString('pt-BR')}** (${doc._dateSource === 'filename' ? 'do nome' : 'created_at'})`
              : doc.data_formatada || doc.created_at?.split('T')[0] || 'N/A';
            
            context += `${i + 1}. **${doc.file_name}**\n`;
            context += `   - Projeto: ${doc.projeto || 'N/A'}\n`;
            context += `   - Tipo: ${doc.tipo_documento || 'N/A'}\n`;
            context += `   - Data: ${dateInfo}\n\n`;
            sources.push({
              fileName: doc.file_name,
              project: doc.projeto || '',
              client: doc.cliente,
            });
          });
          
          // If temporal query, add explicit answer for the user
          if (temporalOrder) {
            const targetDoc = docs[0];
            const targetLabel = temporalOrder === 'latest' ? 'mais recente' : 'mais antigo';
            context += `\n---\n**RESPOSTA DIRETA**: O documento ${targetLabel} é **${targetDoc.file_name}**`;
            if (targetDoc._parsedDate) {
              context += ` (data: ${targetDoc._parsedDate.toLocaleDateString('pt-BR')})`;
            }
            context += '.\n';
          }
        }
        break;
      }

      case 'list_projects': {
        const fetchLimit = (intent.params?.countOnly || intent.params?.showAll) ? 100 : limit;
        const projects = await executeListProjects(bakeryClient, fetchLimit);
        
        if (projects.length === 0) {
          context = 'Nenhum projeto encontrado.';
        } else if (intent.params?.countOnly) {
          let directResponse = `Temos **${projects.length} projetos** na base.\n\nTop 5 com mais documentos:\n`;
          projects.slice(0, 5).forEach((p, i) => {
            directResponse += `${i + 1}. **${p.project}** - ${p.doc_count} docs\n`;
          });
          return new Response(
            JSON.stringify({ response: directResponse, sources: [], intent: 'list_projects' }),
            { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          );
        } else if (intent.params?.showAll) {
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
            context += `- Cliente: ${document.cliente || 'N/A'}\n`;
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
          context = 'O usuário está cumprimentando. Responda de forma amigável e pergunte como pode ajudar.';
          break;
        }
        
        // Pass projectFilter to hybrid search
        const enrichedChunks = await executeHybridSearch(bakeryClient, message, openaiKey, clientFilter);
        
        if (enrichedChunks.length === 0) {
          context = 'Não encontrei informações relevantes na base de conhecimento.';
        } else {
          // Group by document
          const docGroups = new Map<string, EnrichedChunk[]>();
          for (const chunk of enrichedChunks) {
            const key = chunk.item_id;
            if (!docGroups.has(key)) docGroups.set(key, []);
            docGroups.get(key)!.push(chunk);
          }
          
          let inventoryLine = '';
          if (clientFilter) {
            const docCount = await getProjectDocCount(bakeryClient, clientFilter);
            if (docCount) inventoryLine = `Inventário do filtro "${clientFilter}": **${docCount} documentos**.\n\n`;
          }

          context = `${inventoryLine}Encontrei ${enrichedChunks.length} trechos relevantes em ${docGroups.size} documentos:\n\n`;
          
          let docIndex = 1;
          for (const [itemId, chunks] of docGroups) {
            if (docIndex > 10) break; // Aumentado para ler mais documentos
            
            const firstChunk = chunks[0];
            const docName = firstChunk.file_name || `Documento ${docIndex}`;
            const project = firstChunk.projeto_guess || 'N/A';
            const client = firstChunk.cliente_guess || 'N/A';
            
            context += `### ${docName}\n`;
            context += `📁 Projeto: ${project} | 👤 Cliente: ${client}\n\n`;
            
            // Include top 2 chunks per document
            chunks.slice(0, 2).forEach(chunk => {
              const text = (chunk.text_chunk || chunk.clean_text || '').substring(0, 500);
              const similarity = chunk.similarity ? ` (${Math.round(chunk.similarity * 100)}%)` : '';
              context += `> ${text}...${similarity}\n\n`;
            });
            
            sources.push({
              fileName: docName,
              project: project,
              client: client,
              similarity: firstChunk.similarity,
            });
            
            docIndex++;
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
        error: (error as Error)?.message,
        response: 'Desculpe, ocorreu um erro. Tente novamente.'
      }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
