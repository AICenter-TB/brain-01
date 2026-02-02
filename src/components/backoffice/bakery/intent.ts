/**
 * Intent detection module for Bakery Knowledge Base
 * 
 * Uses keyword-based detection with text normalization for robust intent parsing.
 * Supports Portuguese natural language variations.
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

// =============================================
// KEYWORD DICTIONARIES
// =============================================

const FILLER_WORDS = [
  'por favor', 'pf', 'pra mim', 'para mim', 'por gentileza', 
  'me', 'aqui', 'agora', 'ok', 'please', 'obrigado', 'obrigada',
  'então', 'entao', 'aí', 'ai', 'lá', 'la', 'né', 'ne'
];

const LIST_VERBS = [
  'liste', 'listar', 'lista', 'traga', 'trazer', 'traz',
  'mostre', 'mostrar', 'mostra', 'exiba', 'exibir', 'exibe',
  'dê', 'de', 'dar', 'quero', 'preciso', 'gostaria', 'poderia',
  'busque', 'buscar', 'encontre', 'encontrar', 'pegue', 'pegar'
];

const DOCUMENT_KEYWORDS = [
  'docs', 'doc', 'docks', 'dock', 'documentos', 'documento',
  'arquivos', 'arquivo', 'files', 'file', 'pdfs', 'pdf'
];

const NAME_KEYWORDS = [
  'nomes', 'nome', 'títulos', 'titulo', 'titulos', 'título',
  'names', 'name', 'lista', 'listagem', 'relação', 'relacao'
];

const ALL_KEYWORDS = ['todos', 'todas', 'all', 'tudo', 'completo', 'completa', 'inteiro', 'inteira'];

const COUNT_KEYWORDS = ['quantos', 'quantas', 'total', 'contagem', 'contar', 'número', 'numero', 'count', 'quantidade'];

const READ_VERBS = [
  'leia', 'ler', 'abra', 'abrir', 'abre', 'traga', 'trazer', 'traz',
  'mostre', 'mostrar', 'mostra', 'exiba', 'exibir', 'busque', 'buscar'
];

const CONTENT_KEYWORDS = [
  'conteúdo', 'conteudo', 'content', 'texto', 'text',
  'inteiro', 'inteira', 'completo', 'completa', 'full', 'integral'
];

const SUMMARY_KEYWORDS = [
  'resumo', 'resuma', 'resumir', 'resumido', 'resumida',
  'sumário', 'sumario', 'summary', 'sumarize', 'sumarizar',
  'sintetize', 'sintetizar', 'síntese', 'sintese'
];

const PRONOUN_REFERENCES = [
  'eles', 'elas', 'deles', 'delas', 'dele', 'dela',
  'isso', 'isto', 'esse', 'essa', 'este', 'esta',
  'os', 'as', 'ele', 'ela'
];

const FILE_EXTENSIONS = ['pdf', 'docx', 'pptx', 'xlsx', 'txt', 'md', 'csv', 'doc', 'ppt', 'xls'];

const EXCLUDED_FILE_NAMES = [
  'documento', 'documentos', 'arquivo', 'arquivos', 'projeto', 'projetos',
  'cliente', 'clientes', 'sobre', 'todos', 'todas', 'mostre', 'traga',
  'lista', 'listar', 'resumo', 'conteudo', 'conteúdo', 'completo', 'este',
  'esse', 'aqui', 'isso', 'nomes', 'nome', 'favor', 'obrigado', 'preciso',
  'quero', 'gostaria', 'poderia', 'melhor', 'formatado', 'organizado'
];

// =============================================
// TEXT NORMALIZATION
// =============================================

/**
 * Normalize text for intent detection:
 * - Lowercase
 * - Remove punctuation (except for file extensions)
 * - Remove filler words
 * - Normalize whitespace
 */
function normalizeText(text: string): string {
  let normalized = (text || '').toLowerCase().trim();
  
  // Remove common punctuation (keep dots for file extensions)
  normalized = normalized.replace(/[,;:!?¿¡"'`´""''«»()[\]{}]/g, ' ');
  
  // Remove filler words (as whole words)
  for (const filler of FILLER_WORDS) {
    const regex = new RegExp(`\\b${escapeRegex(filler)}\\b`, 'gi');
    normalized = normalized.replace(regex, ' ');
  }
  
  // Normalize whitespace
  normalized = normalized.replace(/\s+/g, ' ').trim();
  
  return normalized;
}

/**
 * Escape special regex characters
 */
function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Check if text contains any word from a list
 */
function containsAny(text: string, words: string[]): boolean {
  const lowerText = ` ${text.toLowerCase()} `;
  return words.some(word => lowerText.includes(` ${word.toLowerCase()} `) || lowerText.includes(` ${word.toLowerCase()}.`));
}

/**
 * Check if text starts with any word from a list
 */
function startsWithAny(text: string, words: string[]): boolean {
  const lowerText = text.toLowerCase();
  return words.some(word => lowerText.startsWith(word.toLowerCase()));
}

// =============================================
// FILE NAME EXTRACTION
// =============================================

/**
 * Extract file name from text, cleaning instructional phrases
 */
function extractFileName(text: string): string | null {
  let cleaned = text;
  
  // Remove instructional prefixes - ordered from most specific to least
  const prefixPatterns = [
    // Natural language patterns like "Achei, queria um resumo deste doc aqui:"
    /^[^:]*:\s*/i, // Remove everything before and including the first colon
    /^(achei|encontrei|aqui está|olha)[,.]?\s*/i,
    /^(queria|quero|gostaria de|preciso de)\s+(um\s+)?(resumo|ver|ler|o conteúdo)\s+(d?este|d?esse|deste|desse|do|da|de)\s+(doc|documento|arquivo)?\s*(aqui)?[:\s]*/i,
    /^(me\s+)?(dá|da|traga|mostre|faz|faça)\s+(um\s+)?(resumo|resumido)\s+(d?este|d?esse|do|da|de)\s+(doc|documento|arquivo)?\s*/i,
    /^(traga|mostre|abra|leia|busque|encontre|exiba)\s+(o\s+)?(conteúdo|conteudo)\s+(completo|inteiro|integral|full)\s+(de|do|da)\s+/i,
    /^(traga|mostre|abra|leia|busque|encontre|exiba)\s+(pra mim|por favor|pf|me)?\s*/i,
    /^(resuma|resumir|resumo)\s+(o\s+)?(documento|arquivo|doc)?\s*/i,
    /^(um\s+)?resumo\s+(d?este|d?esse|do|da|de)\s+(doc|documento|arquivo)?\s*/i,
  ];
  
  for (const pattern of prefixPatterns) {
    cleaned = cleaned.replace(pattern, '');
  }
  
  // Remove trailing instructions
  cleaned = cleaned.replace(/\s*["'"]\s*to see the full content\.?$/i, '');
  cleaned = cleaned.replace(/\s*-+\s*(planilha|relatorio|apresentacao|contrato|manual|proposta|outro).*$/i, '');
  cleaned = cleaned.trim();
  
  // Try to find file with extension (strongest signal)
  const extensionPattern = new RegExp(
    `([a-zA-Z0-9\\[\\]][^\\n]{2,}\\.(${FILE_EXTENSIONS.join('|')}))`,
    'i'
  );
  const extensionMatch = cleaned.match(extensionPattern);
  if (extensionMatch) {
    let fileName = extensionMatch[1].trim();
    // Clean trailing metadata
    fileName = fileName.replace(/\s*[—–-]\s*(planilha|relatorio|apresentacao|contrato|manual|proposta|outro).*$/i, '').trim();
    fileName = fileName.replace(/["\s]+$/g, '').trim();
    return fileName;
  }
  
  // Try card patterns (common in Bakery)
  const cardMatch = cleaned.match(/\b(card[_-]?\d+[a-zA-Z0-9_-]*)\b/i);
  if (cardMatch) {
    return cardMatch[1];
  }
  
  // Try quoted file names
  const quotedMatch = cleaned.match(/["']([^"']+)["']/);
  if (quotedMatch) {
    const candidate = quotedMatch[1];
    if (!EXCLUDED_FILE_NAMES.includes(candidate.toLowerCase())) {
      return candidate;
    }
  }
  
  // Try general token pattern
  const tokenMatch = cleaned.match(/\b([a-zA-Z][a-zA-Z0-9._-]{3,}[a-zA-Z0-9])\b/);
  if (tokenMatch) {
    const candidate = tokenMatch[1];
    if (!EXCLUDED_FILE_NAMES.includes(candidate.toLowerCase())) {
      return candidate.replace(/[\]\[(){}<>,;:!?"']+$/g, '');
    }
  }
  
  return null;
}

// =============================================
// INTENT DETECTION
// =============================================

/**
 * Parse user query to detect intent
 */
export function parseBakeryIntent(text: string): BakeryIntent {
  const raw = (text || '').trim();
  if (!raw) return { type: 'unknown' };
  
  const normalized = normalizeText(raw);
  const lower = raw.toLowerCase();
  
  // =============================================
  // INTENT 1: List documents (Fast-Path)
  // =============================================
  const wantsList = detectListIntent(normalized, lower);
  
  if (wantsList) {
    const wantsCsv = /csv/i.test(raw);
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
  if (containsAny(normalized, COUNT_KEYWORDS) && containsAny(normalized, DOCUMENT_KEYWORDS)) {
    return { type: 'count_documents' };
  }

  // =============================================
  // INTENT 3: Read specific document
  // =============================================
  const readIntent = detectReadIntent(raw, normalized, lower);
  if (readIntent) {
    return readIntent;
  }

  // =============================================
  // INTENT 4: Semantic search (topic-based)
  // =============================================
  const semanticPatterns = [
    /\b(quais?|qual)\s+(docs?|documentos?|arquivos?)\s+(falam?|tratam?|mencionam?|discutem?)\s+(sobre|de|do|da)\s+(.+)/i,
    /\b(docs?|documentos?|arquivos?)\s+(que\s+)?(falam?|tratam?|mencionam?|discutem?)\s+(sobre|de|do|da)\s+(.+)/i,
    /\b(buscar?|procurar?|encontrar?)\s+(sobre|por)\s+(.+)/i,
    /\b(fale?|conte?|explique?)\s+(sobre|de|do|da)\s+(.+)/i
  ];

  for (const pattern of semanticPatterns) {
    const match = raw.match(pattern);
    if (match) {
      const topic = match[match.length - 1]?.trim();
      if (topic && topic.length > 2) {
        return { type: 'semantic_search', topic };
      }
    }
  }

  // Default: treat as semantic search if there's meaningful content
  if (raw.length > 5) {
    return { type: 'semantic_search', topic: raw };
  }

  return { type: 'unknown' };
}

/**
 * Detect if user wants to list documents
 */
function detectListIntent(normalized: string, lower: string): boolean {
  // Pattern 1: Verb + document/name keywords
  const hasListVerb = containsAny(normalized, LIST_VERBS);
  const hasDocKeyword = containsAny(normalized, DOCUMENT_KEYWORDS);
  const hasNameKeyword = containsAny(normalized, NAME_KEYWORDS);
  
  if (hasListVerb && (hasDocKeyword || hasNameKeyword)) {
    return true;
  }
  
  // Pattern 2: "quero/preciso" + name/document keywords
  if ((normalized.includes('quero') || normalized.includes('preciso')) && 
      (hasNameKeyword || hasDocKeyword)) {
    return true;
  }
  
  // Pattern 3: Pronoun references (follow-up questions)
  if (hasListVerb && containsAny(normalized, PRONOUN_REFERENCES)) {
    return true;
  }
  
  // Pattern 4: Starts with name keywords (implicit request)
  if (startsWithAny(normalized, ['nomes', 'nome', 'lista', 'os nomes', 'os docs'])) {
    return true;
  }
  
  // Pattern 5: Short pronoun-only phrases like "e os nomes?"
  if (/^e?\s*(os|as)?\s*nomes?\s*(deles?|delas?)?\s*\??$/i.test(normalized)) {
    return true;
  }
  
  // Pattern 6: "todos os docs/documentos" without explicit verb
  if (containsAny(normalized, ALL_KEYWORDS) && hasDocKeyword) {
    // Make sure it's not asking for content
    if (!containsAny(normalized, CONTENT_KEYWORDS) && !containsAny(normalized, SUMMARY_KEYWORDS)) {
      return true;
    }
  }
  
  return false;
}

/**
 * Detect if user wants to read a specific document
 */
function detectReadIntent(raw: string, normalized: string, lower: string): BakeryIntent | null {
  const wantsContent = containsAny(normalized, CONTENT_KEYWORDS) || containsAny(normalized, READ_VERBS);
  const wantsSummary = containsAny(normalized, SUMMARY_KEYWORDS);
  const wantsFull = containsAny(normalized, ['completo', 'inteiro', 'integral', 'full']);
  
  // Try to extract file name
  const fileNameQuery = extractFileName(raw);
  
  if (!fileNameQuery) {
    return null;
  }
  
  // Check if file has extension (strongest signal)
  const hasExtension = FILE_EXTENSIONS.some(ext => 
    fileNameQuery.toLowerCase().endsWith(`.${ext}`)
  );
  
  // Trigger read_document if:
  // 1. User explicitly asks for content/summary/full AND has a filename
  // 2. User mentions a filename (with extension) and uses action verbs
  if ((wantsContent || wantsSummary || wantsFull) && fileNameQuery) {
    return {
      type: 'read_document',
      fileNameQuery,
      wantsSummary: wantsSummary || /resumido/i.test(lower),
      wantsFull: wantsFull || wantsContent
    };
  }
  
  // If user has a file with extension AND an action verb
  if (fileNameQuery && hasExtension && containsAny(normalized, READ_VERBS)) {
    return {
      type: 'read_document',
      fileNameQuery,
      wantsSummary: false,
      wantsFull: true
    };
  }
  
  return null;
}

// =============================================
// LEGACY & UTILITY FUNCTIONS
// =============================================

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
