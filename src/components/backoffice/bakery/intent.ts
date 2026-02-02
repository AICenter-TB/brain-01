/**
 * Intent detection module for Bakery Knowledge Base
 * 
 * Detects user intent to route queries to the optimal flow:
 * 1. Fast-Path Listing - Direct SQL for document names/counts
 * 2. Document Reading - Reconstruct content from chunks
 * 3. Semantic Search - Vector similarity for topic-based queries
 */

export type BakeryIntent =
  | { type: 'list_documents'; limit: number; format: 'comma' | 'csv' }
  | { type: 'read_document'; fileNameQuery: string; wantsSummary: boolean; wantsFull: boolean }
  | { type: 'count_documents' }
  | { type: 'semantic_search'; topic: string }
  | { type: 'unknown' };

// Legacy export for backwards compatibility
export type BakeryReadIntent = {
  type: 'read_document';
  fileNameQuery: string;
  wantsSummary: boolean;
};

/**
 * Parse user query to detect intent
 */
export function parseBakeryIntent(text: string): BakeryIntent {
  const raw = (text || '').trim();
  if (!raw) return { type: 'unknown' };

  const lower = raw.toLowerCase();

  // =============================================
  // INTENT 1: List documents (Fast-Path)
  // =============================================
  // Flexible filler pattern that can appear anywhere in the phrase
  // Examples:
  // - "Liste pra mim o nome dos docs"
  // - "Traga, por favor, os nomes de todos os documentos"
  // - "Quero os nomes dos documentos"
  const fillerWords = /,?\s*(por favor|pf|pra mim|para mim|por gentileza),?\s*/gi;
  const cleanedForList = raw.replace(fillerWords, ' ').replace(/\s+/g, ' ').trim();
  
  // Pattern 1: Explicit list request with document keywords (flexible order)
  const wantsListExplicit = /\b(liste?|listar|traga|trazer|mostre|mostrar)\b.*\b(todos?|todas?)?\s*(os\s+)?(nomes?|docs?|docks?|documentos?|arquivos?)\b/i.test(cleanedForList);
  
  // Pattern 2: "liste eles/deles/os nomes" - pronoun references
  const wantsListPronoun = /(liste?|listar)\s+(o\s+nome\s+)?(deles?|delas?|eles?|elas?|os|as)/i.test(cleanedForList);
  
  // Pattern 3: "mostre os nomes" or "me dê a lista"
  const wantsListNames = /(mostre?|mostrar|traga|trazer|dê|de)\s+(os\s+)?(nomes?|lista)/i.test(cleanedForList);
  
  // Pattern 4: Short pronoun-only phrases like "e os nomes?" or "e os nomes deles?"
  const shortPronounList = /^e?\s*(os|as)?\s*nomes?\s*(deles?|delas?)?\s*\??$/i.test(cleanedForList);
  
  // Pattern 5: Generic pronoun reference like "quero ver eles" or "me mostre eles"
  const genericPronounList = /\b(quero|mostre?|liste?|traga)\s+(ver\s+)?(eles?|elas?|os|as)\b/i.test(cleanedForList);
  
  // Pattern 6: "quero os nomes" / "preciso dos nomes" / "me dê os nomes"
  const wantsNamesSimple = /\b(quero|preciso|me\s+d[êea])\s+(d?os?\s+)?(nomes?|lista)\s+(d[oe]s?\s+)?(docs?|documentos?|arquivos?)?/i.test(cleanedForList);
  
  // Pattern 7: "nomes dos documentos" without explicit verb (as a request)
  const implicitListRequest = /^(os\s+)?nomes?\s+(d[oe]s?\s+)?(todos?\s+)?(os\s+)?(docs?|documentos?|arquivos?)/i.test(cleanedForList);
  
  const wantsList = wantsListExplicit || wantsListPronoun || wantsListNames || shortPronounList || genericPronounList || wantsNamesSimple || implicitListRequest;
  const wantsCsv = /csv/i.test(raw);
  
  if (wantsList) {
    // Extract number if specified
    const numberMatch = raw.match(/\b(\d{1,4})\b/);
    const limit = numberMatch ? Math.min(Number(numberMatch[1]), 1000) : 100;
    
    return {
      type: 'list_documents',
      limit,
      format: wantsCsv ? 'csv' : 'comma'
    };
  }

  // =============================================
  // INTENT 2: Count documents
  // =============================================
  // Accept common misspelling "docks" as well.
  const docToken = String.raw`(?:docs?|docks?|documentos?|arquivos?)`;
  const wantsCount = new RegExp(String.raw`\b(quantos?|quantas?|total|contagem|contar)\b.*\b${docToken}\b`, 'i').test(raw) ||
                     new RegExp(String.raw`\b${docToken}\b.*\b(quantos?|quantas?|total)\b`, 'i').test(raw) ||
                     // "Quantos docs tem?" / "Quantos docs o X tem?"
                     new RegExp(String.raw`\bquantos?\b.*\b${docToken}\b.*\btem\b`, 'i').test(raw);
  
  if (wantsCount) {
    return { type: 'count_documents' };
  }

  // =============================================
  // INTENT 3: Read specific document
  // =============================================
  // Detect explicit content requests
  const wantsContent = /(traga|trazer|mostre|mostrar|abra|abrir|leia|ler)\s+(o\s+)?(conteu?do|inteiro|completo|documento)/i.test(raw);
  const wantsSummary = /(resum|sumar|summary)/i.test(raw);
  // IMPORTANT: avoid matching common list phrases like "todos os docs".
  // We only treat as "full content" when the user explicitly asks for complete/integral/full.
  const wantsFull = /\b(completo|inteiro|integral|full)\b/i.test(raw);
  
  // NEW: Detect when user is asking for a specific file with "traga", "mostre", "abra", etc.
  // Patterns like: "traga este", "mostre esse", "abra este arquivo", "traga por favor"
  const wantsSpecificFile = /\b(traga|trazer|mostre|mostrar|abra|abrir|leia|ler)\s+(este|esse|isso|ela|ele|pra mim|por favor|pf)?\s*(este|esse|isso|ela|ele|por favor|pf)?/i.test(raw);

  // Look for file name patterns
  const filePatterns = [
    // Explicit file with extension (most specific - prioritize)
    /\b([a-zA-Z0-9][a-zA-Z0-9._\-\[\]\(\) ]{2,}\.(pdf|docx|pptx|xlsx|txt|md))\b/i,
    // Card patterns (common in Bakery): card18_Urubatan, card_123
    /\b(card[_-]?\d+[a-zA-Z0-9_-]*)\b/i,
    // Quoted file names
    /"([^"]+)"/,
    /'([^']+)'/,
    // General token pattern (letters, numbers, underscore, dash)
    /\b([a-zA-Z][a-zA-Z0-9._-]{3,}[a-zA-Z0-9])\b/
  ];

  let fileNameQuery: string | null = null;
  
  // Clean the raw input: remove instructional prefixes
  let cleanedRaw = raw
    // Remove common instructional phrases
    .replace(/^(traga|mostre|abra|leia|busque|encontre)\s+(o\s+)?(conteúdo|conteudo)\s+(completo|inteiro|integral|full)\s+(de|do|da)\s+/i, '')
    .replace(/^(traga|mostre|abra|leia|busque|encontre)\s+(pra mim|por favor|pf)?\s*/i, '')
    .replace(/\s*"\s*to see the full content\.?$/i, '') // Remove trailing instruction from suggested text
    .trim();
  
  // First, try to find file with extension (strongest signal)
  const extensionMatch = cleanedRaw.match(/([a-zA-Z0-9\[\]][^\n]{2,}\.(pdf|docx|pptx|xlsx|txt|md))/i);
  if (extensionMatch) {
    // Clean up the match - take just the filename part
    let candidate = extensionMatch[1].trim();
    // Remove trailing metadata like " — planilha (02/03/2023)"
    candidate = candidate.replace(/\s*[—–-]\s*(planilha|relatorio|apresentacao|contrato|manual|proposta|outro).*$/i, '').trim();
    // Remove trailing quotes or punctuation
    candidate = candidate.replace(/["\s]+$/g, '').trim();
    fileNameQuery = candidate;
  }
  
  // Fallback to other patterns if no extension match
  if (!fileNameQuery) {
    for (const pattern of filePatterns) {
      const match = cleanedRaw.match(pattern);
      if (match) {
        const candidate = match[1];
        // Exclude common Portuguese words that aren't file names
        const excluded = ['documento', 'documentos', 'arquivo', 'arquivos', 'projeto', 'projetos', 
                         'cliente', 'clientes', 'natura', 'sobre', 'todos', 'todas', 'mostre',
                          'traga', 'lista', 'listar', 'resumo', 'conteudo', 'completo', 'este', 'esse'];
        if (!excluded.includes(candidate.toLowerCase())) {
          fileNameQuery = candidate.replace(/[\]\[(){}<>,;:!?"']+$/g, '');
          break;
        }
      }
    }
  }

  // Trigger read_document if:
  // 1. User explicitly asks for content/summary/full AND has a filename
  // 2. User mentions a filename (with extension) and uses action verbs like "traga este"
  if ((wantsContent || wantsSummary || wantsFull) && fileNameQuery) {
    return {
      type: 'read_document',
      fileNameQuery,
      wantsSummary: wantsSummary || /resumido/i.test(lower),
      wantsFull: wantsFull || wantsContent
    };
  }
  
  // NEW: If user has a file with extension AND an action verb, treat as read request
  if (fileNameQuery && /\.(pdf|docx|pptx|xlsx|txt|md)/i.test(fileNameQuery) && wantsSpecificFile) {
    return {
      type: 'read_document',
      fileNameQuery,
      wantsSummary: false,
      wantsFull: true
    };
  }

  // =============================================
  // INTENT 4: Semantic search (topic-based)
  // =============================================
  const topicPatterns = [
    /\b(quais?|qual)\s+(docs?|documentos?|arquivos?)\s+(falam?|tratam?|mencionam?|discutem?)\s+(sobre|de|do|da)\s+(.+)/i,
    /\b(docs?|documentos?|arquivos?)\s+(que\s+)?(falam?|tratam?|mencionam?|discutem?)\s+(sobre|de|do|da)\s+(.+)/i,
    /\b(buscar?|procurar?|encontrar?)\s+(sobre|por)\s+(.+)/i,
    /\b(fale?|conte?|explique?)\s+(sobre|de|do|da)\s+(.+)/i
  ];

  for (const pattern of topicPatterns) {
    const match = raw.match(pattern);
    if (match) {
      // Get the last captured group (the topic)
      const topic = match[match.length - 1]?.trim();
      if (topic && topic.length > 2) {
        return {
          type: 'semantic_search',
          topic
        };
      }
    }
  }

  // Default: treat as semantic search if there's meaningful content
  if (raw.length > 5) {
    return {
      type: 'semantic_search',
      topic: raw
    };
  }

  return { type: 'unknown' };
}

/**
 * Legacy function for backwards compatibility
 */
export function parseBakeryReadIntent(text: string): BakeryReadIntent | null {
  const intent = parseBakeryIntent(text);
  
  if (intent.type === 'read_document') {
    return {
      type: 'read_document',
      fileNameQuery: intent.fileNameQuery,
      wantsSummary: intent.wantsSummary
    };
  }
  
  return null;
}

/**
 * Normalize file token for matching
 */
export function normalizeFileToken(token: string): string {
  return (token || '')
    .trim()
    .toLowerCase()
    .replace(/\.(pdf|docx|pptx|xlsx|txt|md)$/i, '');
}

/**
 * Check if query mentions a specific project
 */
export function detectProjectMention(query: string, projectNames: string[]): string | null {
  const lowerQuery = query.toLowerCase();
  for (const name of projectNames) {
    if (lowerQuery.includes(name.toLowerCase())) {
      return name;
    }
  }
  return null;
}
