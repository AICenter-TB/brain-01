import "https://deno.land/x/xhr@0.1.0/mod.ts";
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.39.3';

/**
 * bakery-intelligent-router - Orquestrador inteligente usando LLM para classificação
 * 
 * Em vez de usar regex/keywords rígidos, este router usa GPT para:
 * 1. Classificar a intenção do usuário de forma natural
 * 2. Extrair parâmetros relevantes (nome de arquivo, projeto, etc.)
 * 3. Rotear para a ação apropriada
 * 4. Gerar resposta conversacional
 * 
 * FLUXO:
 * 1. Usuário envia mensagem natural
 * 2. LLM classifica: list_documents | read_document | search | count | general_question
 * 3. Sistema executa ação
 * 4. LLM gera resposta final com os dados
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

// Intent classification schema
interface ClassifiedIntent {
  intent: 'list_documents' | 'list_projects' | 'read_document' | 'summarize_document' | 'search' | 'count' | 'general_question';
  confidence: number;
  parameters: {
    fileName?: string;
    projectName?: string;
    documentType?: string;
    limit?: number;
    searchQuery?: string;
    wantsSummary?: boolean;
    wantsFullContent?: boolean;
  };
  reasoning: string;
}

// Prompt for intent classification
const CLASSIFICATION_PROMPT = `You are an intent classifier for a knowledge base chat system called "The Bakery".

Your job is to analyze the user's message and classify their intent. The user is interacting with a document database.

## AVAILABLE INTENTS

1. **list_documents**: User wants to see a list of document names/files
   - Examples: "liste os documentos", "mostre os arquivos", "quais docs tem?", "100 documentos", "nomes dos arquivos"
   - IMPORTANT: "docs" is an abbreviation for "documentos" (documents), NOT projects!
   - Phrases like "liste 5 docs da Natura", "mostre uns docs", "traga os docs" = list_documents
   - If user mentions a project name + asks for docs/arquivos = list_documents filtered by that project
   
2. **list_projects**: User wants to see a list of projects/clients in the database
   - Examples: "liste os projetos", "quais projetos existem?", "mostre os clientes", "50 projetos", "projetos disponíveis"
   - Only use this when user explicitly asks for PROJECTS or CLIENTS, not documents
   - Extract limit if specified (e.g., "50 projetos" → limit: 50)
   
3. **read_document**: User wants to read/open a specific document
   - Examples: "abra o arquivo X", "mostre o conteúdo de Y", "leia o documento Z"
   - MUST extract the fileName parameter
   
4. **summarize_document**: User wants a summary of a specific document
   - Examples: "resuma o documento X", "faça um resumo de Y", "summarize Z"
   - MUST extract the fileName parameter
   
5. **search**: User wants to search for information across documents (semantic search)
   - Examples: "o que fala sobre marketing?", "encontre informações sobre vendas", "busque dados de receita"
   - Also use for queries about specific projects when no document name is given: "fale sobre o projeto X", "o que tem sobre Natura"
   
6. **count**: User wants to know how many documents exist
   - Examples: "quantos documentos?", "total de arquivos", "contagem"
   
7. **general_question**: General questions about the knowledge base or conversational follow-ups
   - Examples: "o que você pode fazer?", "ajuda", "como funciona?"

## IMPORTANT RULES

1. If the user mentions a specific file name (especially with extensions like .pdf, .docx, .xlsx, .pptx), extract it as fileName
2. If the user uses pronouns like "ele", "esse", "este", "isso" referring to a previous document, set intent as "read_document" or "summarize_document" with fileName: "CONTEXT_REFERENCE"
3. If the user asks for "resumo", "resuma", "summarize", classify as "summarize_document"
4. If the user asks for "conteúdo completo", "conteúdo integral", "full content", classify as "read_document" with wantsFullContent: true
5. Numbers in the query often indicate limits for listing (e.g., "100 documentos" → limit: 100)
6. Be flexible - users speak naturally, not in commands

## CRITICAL RULES

1. NEVER invent or hallucinate data. If you don't know, classify as "search" to query the database.
2. When user asks about a specific project (e.g., "Projeto L1", "fale sobre Natura"), use "search" intent with projectName parameter.
3. For listing projects, ALWAYS use "list_projects" intent - the system will query the real database.

## OUTPUT FORMAT

Respond with a valid JSON object:
{
  "intent": "one_of_the_intents",
  "confidence": 0.0 to 1.0,
  "parameters": {
    "fileName": "extracted file name if any",
    "projectName": "project name if asking about a specific project",
    "documentType": "document type if specified",
    "limit": number_if_specified,
    "searchQuery": "the search topic if intent is search",
    "wantsSummary": true/false,
    "wantsFullContent": true/false
  },
  "reasoning": "brief explanation of why this classification"
}`;

async function classifyIntent(
  query: string,
  conversationHistory: Array<{ role: string; content: string }>,
  openAIKey: string
): Promise<ClassifiedIntent> {
  const historyContext = conversationHistory.length > 0
    ? `\n\nPrevious messages (for context):\n${conversationHistory.slice(-4).map(m => `${m.role}: ${m.content}`).join('\n')}`
    : '';

  const response = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${openAIKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: 'gpt-4o-mini',
      messages: [
        { role: 'system', content: CLASSIFICATION_PROMPT },
        { role: 'user', content: `User message: "${query}"${historyContext}\n\nClassify the intent:` }
      ],
      temperature: 0.1,
      max_tokens: 500,
      response_format: { type: 'json_object' }
    }),
  });

  if (!response.ok) {
    console.error('[router] OpenAI classification error:', response.status);
    // Fallback to search intent
    return {
      intent: 'search',
      confidence: 0.5,
      parameters: { searchQuery: query },
      reasoning: 'Fallback due to classification error'
    };
  }

  const data = await response.json();
  const content = data.choices[0]?.message?.content;
  
  try {
    const parsed = JSON.parse(content);
    console.log('[router] Classified intent:', parsed);
    return parsed as ClassifiedIntent;
  } catch (e) {
    console.error('[router] Failed to parse classification:', content);
    return {
      intent: 'search',
      confidence: 0.5,
      parameters: { searchQuery: query },
      reasoning: 'Fallback due to parse error'
    };
  }
}

async function executeAction(
  intent: ClassifiedIntent,
  activeProject: string | null,
  bakeryClient: any,
  openAIKey: string
): Promise<{ success: boolean; data: any; action: string }> {
  const { intent: intentType, parameters } = intent;
  
  console.log('[router] Executing action:', intentType, parameters);

  switch (intentType) {
    case 'list_documents': {
      const limit = parameters.limit || 500; // Aumentado para projetos grandes
      
      // First, get the total count for this project (without limit)
      let countQuery = bakeryClient
        .from('vw_project_documents')
        .select('item_id', { count: 'exact', head: true });
      
      if (activeProject) {
        countQuery = countQuery.ilike('projeto', `%${activeProject}%`);
      }
      
      const { count: projectDocCount } = await countQuery;
      
      // Now get the limited document list
      let query = bakeryClient
        .from('vw_project_documents')
        .select('item_id, file_name, tipo_documento, cliente, projeto, data_formatada, ano, mes, total_chunks')
        .order('file_name', { ascending: true });
      
      if (activeProject) {
        query = query.ilike('projeto', `%${activeProject}%`);
      }
      
      query = query.limit(limit);

      const { data, error } = await query;
      
      if (error) {
        console.error('[router] List error:', error);
        return { success: false, data: error.message, action: 'list_documents' };
      }
      
      console.log('[router] List documents: found', projectDocCount, 'total,', data?.length, 'returned (limit:', limit, ')');

      return { 
        success: true, 
        data: { 
          documents: data, 
          count: data?.length || 0,
          totalProjectDocuments: projectDocCount || 0,
          requestedLimit: limit,
          projectFilter: activeProject
        },
        action: 'list_documents'
      };
    }

    case 'list_projects': {
      const limit = parameters.limit || 50;
      
      const { data, error } = await bakeryClient
        .from('vw_project_catalog')
        .select('project_name, client_name, document_count, total_words, document_types')
        .order('project_name', { ascending: true })
        .limit(limit);

      if (error) {
        console.error('[router] List projects error:', error);
        return { success: false, data: error.message, action: 'list_projects' };
      }

      // Filter out null/empty project names and deduplicate
      const uniqueProjects = data
        ?.filter((p: any) => p.project_name && p.project_name.trim() !== '')
        .reduce((acc: any[], curr: any) => {
          if (!acc.find(p => p.project_name === curr.project_name)) {
            acc.push(curr);
          }
          return acc;
        }, []) || [];

      return { 
        success: true, 
        data: { projects: uniqueProjects, count: uniqueProjects.length },
        action: 'list_projects'
      };
    }

    case 'read_document':
    case 'summarize_document': {
      const rawFileName = parameters.fileName;

      /**
       * Remove diacritics to make filename matching tolerant to accents.
       * Postgres ILIKE is accent-sensitive unless unaccent is enabled, so we normalize on the app side.
       */
      const removeDiacritics = (value: string): string => {
        try {
          // NFD splits diacritics into combining marks (safe for accent stripping)
          return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
        } catch {
          return value;
        }
      };

      /**
       * Sanitize a candidate string to be safely embedded into Postgrest OR filters.
       * We keep it simple: remove commas (separator), percent (wildcard injection), and trim.
       */
      const sanitizeForIlike = (value: string): string =>
        (value || '')
          .replace(/[%]/g, ' ')
          .replace(/[,]/g, ' ')
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, 200);

      // Normalize filename to be resilient to user formatting issues.
      // Users often paste names with leading/trailing spaces, quotes, punctuation, or Markdown emphasis.
      const normalizeFileName = (value: string): string => {
        // Normalize unicode + trim (also removes trailing spaces that caused strict matching issues)
        let s = value.normalize('NFKC').trim();

        // Remove surrounding quotes/backticks
        s = s.replace(/^[\s"'`]+|[\s"'`]+$/g, '');

        // Remove common Markdown wrappers (e.g., _file.pdf_, **file.pdf**)
        s = s.replace(/^[*_~]+|[*_~]+$/g, '');

        // Remove trailing punctuation users add after the name
        s = s.replace(/[\s\.,;:!\?]+$/g, '');

        // Collapse multiple whitespace
        s = s.replace(/\s+/g, ' ');

        return s;
      };

      const fileName = rawFileName ? normalizeFileName(rawFileName) : rawFileName;
      
      if (!fileName || fileName === 'CONTEXT_REFERENCE') {
        return { 
          success: false, 
          data: 'Não consegui identificar qual documento você quer. Por favor, mencione o nome do arquivo.',
          action: intentType
        };
      }

      // Use a fuzzy base name (without extension) for tolerant matching.
      // Example: "Gates 1 a 4 - Natura Startups.pdf" => "Gates 1 a 4 - Natura Startups"
      const baseName = fileName
        .replace(/\.(pdf|docx|pptx|xlsx|txt|md|csv)$/i, '')
        .trim();

      const baseNameNoAccents = removeDiacritics(baseName);

      const fileNameCandidates = Array.from(
        new Set([
          sanitizeForIlike(baseName),
          sanitizeForIlike(baseNameNoAccents),
        ].filter(Boolean))
      );

      if (!baseName) {
        return {
          success: false,
          data: 'Não consegui identificar o nome do documento (o nome ficou vazio após normalização). Tente colar o nome completo do arquivo novamente.',
          action: intentType,
        };
      }

      // Step 1: Find document metadata
      let docQuery = bakeryClient
        .from('stg_docs_embedded')
        .select('item_id, file_name, file_ext, path_full, tipo_documento, escopo, cliente_guess, projeto_guess, tags, word_count, created_at')

      // Match by multiple candidates (with and without accents)
      if (fileNameCandidates.length === 1) {
        docQuery = docQuery.ilike('file_name', `%${fileNameCandidates[0]}%`);
      } else {
        const orClause = fileNameCandidates
          .map((c) => `file_name.ilike.%${c}%`)
          .join(',');
        docQuery = docQuery.or(orClause);
      }

      if (activeProject) {
        docQuery = docQuery.ilike('projeto_guess', `%${activeProject}%`);
      }

      const { data: docs, error: docError } = await docQuery.limit(5);

      if (docError || !docs || docs.length === 0) {
        // Diagnostic: check if the document exists in the Bakery base but outside the active project.
        // This prevents confusing “found in search, not found in read” situations.
        let diagnosticMessage = `Documento "${fileName}" não encontrado`;
        if (activeProject) {
          diagnosticMessage += ` no projeto "${activeProject}".`;

          let anywhereQuery = bakeryClient
            .from('stg_docs_embedded')
            .select('file_name, projeto_guess, cliente_guess')
            .limit(3);

          if (fileNameCandidates.length === 1) {
            anywhereQuery = anywhereQuery.ilike('file_name', `%${fileNameCandidates[0]}%`);
          } else {
            const orClause = fileNameCandidates
              .map((c) => `file_name.ilike.%${c}%`)
              .join(',');
            anywhereQuery = anywhereQuery.or(orClause);
          }

          const { data: anywhereHits } = await anywhereQuery;

          if (anywhereHits && anywhereHits.length > 0) {
            const hints = anywhereHits
              .map((d: any) => `- ${d.file_name} (Projeto: ${d.projeto_guess || 'N/A'}, Cliente: ${d.cliente_guess || 'N/A'})`)
              .join('\n');
            diagnosticMessage += `\n\nEu encontrei documentos com nome parecido em OUTROS projetos (não necessariamente "${activeProject}"):\n${hints}\n\nSugestão: copie e cole o nome EXATO do arquivo que aparece na lista de documentos do projeto.`;
          } else {
            diagnosticMessage += `\n\nSugestões:\n- Talvez o nome esteja com acentuação diferente (ex.: "Sustentavel" vs "Sustentável")\n- Tente pedir: "liste 10 documentos da ${activeProject} que contenham Bolsa de Valor" e copie o nome exato\n- Ou envie um trecho do nome (ex.: "Desenvolvimento Sustent")`;
          }
        } else {
          diagnosticMessage += '.';
        }

        return {
          success: false,
          data: diagnosticMessage,
          action: intentType,
        };
      }

      const targetDoc = docs[0];

      // Step 2: Fetch all chunks
      const { data: chunks, error: chunksError } = await bakeryClient
        .from('stg_chunks_embedded')
        .select('chunk_index, text_chunk, clean_text, content, word_count')
        .eq('item_id', targetDoc.item_id)
        .order('chunk_index', { ascending: true });

      if (chunksError) {
        return { 
          success: true, 
          data: { document: targetDoc, fullContent: null, chunkCount: 0 },
          action: intentType
        };
      }

      // Step 3: Reconstruct content
      const fullContent = (chunks || [])
        .map((c: any) => c.text_chunk || c.clean_text || c.content || '')
        .join('\n\n');

      return { 
        success: true, 
        data: { 
          document: targetDoc, 
          fullContent,
          chunkCount: chunks?.length || 0,
          wantsSummary: intentType === 'summarize_document' || parameters.wantsSummary
        },
        action: intentType
      };
    }

    case 'count': {
      let query = bakeryClient
        .from('vw_project_catalog')
        .select('project_name, document_count, total_words');

      if (activeProject) {
        query = query.ilike('project_name', `%${activeProject}%`);
      }

      const { data, error } = await query;

      if (error) {
        return { success: false, data: error.message, action: 'count' };
      }

      const totalDocs = (data || []).reduce((sum: number, p: any) => sum + (p.document_count || 0), 0);
      
      return { 
        success: true, 
        data: { 
          totalDocuments: totalDocs,
          projects: data,
          activeProject
        },
        action: 'count'
      };
    }

    case 'search': {
      const searchQuery = parameters.searchQuery || '';
      const projectName = parameters.projectName || activeProject;
      
      console.log('[router] Semantic search for:', searchQuery, 'in project:', projectName);
      
      let results: any[] = [];
      let matchingDocs: any[] = [];
      
      // ==========================
      // STEP 0: Get project documents first to limit scope
      // ==========================
      let projectItemIds: Set<string> = new Set();
      let allProjectDocs: any[] = [];
      
      if (projectName) {
        const { data: projectDocs, error: projError } = await bakeryClient
          .from('stg_docs_embedded')
          .select('item_id, file_name, projeto_guess, tipo_documento, cliente_guess, word_count')
          .ilike('projeto_guess', `%${projectName}%`);
        
        if (!projError && projectDocs) {
          allProjectDocs = projectDocs;
          projectItemIds = new Set(projectDocs.map((d: any) => d.item_id));
          console.log('[router] Found', projectDocs.length, 'documents in project', projectName);
        }
      }
      
      // ==========================
      // STEP 1: Try Hybrid Search (Vector + Text) via RPC
      // ==========================
      try {
        // Generate embedding for the search query
        const embeddingResponse = await fetch('https://api.openai.com/v1/embeddings', {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${openAIKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            model: 'text-embedding-3-small',
            input: searchQuery,
          }),
        });
        
        if (embeddingResponse.ok) {
          const embeddingData = await embeddingResponse.json();
          const queryEmbedding = embeddingData.data?.[0]?.embedding;
          
          if (queryEmbedding) {
            console.log('[router] Generated embedding, calling hybrid_search_chunks');
            
            // Call the hybrid search RPC function with lower threshold for more results
            const { data: hybridResults, error: hybridError } = await bakeryClient.rpc(
              'hybrid_search_chunks',
              {
                query_embedding: queryEmbedding,
                query_text: searchQuery,
                match_threshold: 0.15, // Lower threshold for more results
                match_count: 100, // Increase to have more candidates before filtering
                k_constant: 60
              }
            );
            
            if (hybridError) {
              console.error('[router] Hybrid search error:', hybridError.message);
            } else if (hybridResults && hybridResults.length > 0) {
              console.log('[router] Hybrid search found', hybridResults.length, 'chunks globally');
              
              // Filter by project if specified
              let filteredResults = hybridResults;
              if (projectName && projectItemIds.size > 0) {
                filteredResults = hybridResults.filter((r: any) => projectItemIds.has(r.item_id));
                console.log('[router] Filtered to', filteredResults.length, 'chunks from project', projectName);
              }
              
              // Enrich results with document metadata
              if (filteredResults.length > 0) {
                results = filteredResults.slice(0, 30).map((chunk: any) => {
                  const doc = allProjectDocs.find((d: any) => d.item_id === chunk.item_id);
                  return {
                    ...chunk,
                    file_name: doc?.file_name,
                    projeto: doc?.projeto_guess,
                    tipo_documento: doc?.tipo_documento,
                    cliente: doc?.cliente_guess,
                    similarity: chunk.vector_similarity || chunk.rrf_score
                  };
                });
                
                // Get unique docs
                const uniqueItemIds = [...new Set(results.map(r => r.item_id))];
                matchingDocs = allProjectDocs.filter(d => uniqueItemIds.includes(d.item_id));
              }
            }
          }
        }
      } catch (embeddingErr) {
        console.error('[router] Embedding generation error:', embeddingErr);
      }
      
      // ==========================
      // STEP 2: Fallback - Text-based search in chunks with multiple strategies
      // ==========================
      if (results.length === 0) {
        console.log('[router] Hybrid search returned no results, trying text fallback');
        
        // Strategy A: Search each word individually with ilike
        const searchTerms = searchQuery
          .toLowerCase()
          .split(/\s+/)
          .filter(t => t.length > 2)
          .map(t => t.replace(/[^a-záàâãéèêíïóôõöúçñ]/gi, '')); // Clean special chars
        
        console.log('[router] Text search terms:', searchTerms);
        
        if (searchTerms.length > 0) {
          // Build query to search for ANY of the terms (OR logic)
          // Also search in content column which might have more text
          let chunkQuery = bakeryClient
            .from('stg_chunks_embedded')
            .select('id, item_id, chunk_index, text_chunk, clean_text, content');
          
          // If we have project filter, only search in those item_ids
          if (projectName && projectItemIds.size > 0) {
            const itemIdsArray = [...projectItemIds];
            chunkQuery = chunkQuery.in('item_id', itemIdsArray);
          }
          
          // Search for any term in clean_text or content
          const orConditions = searchTerms
            .map(term => `clean_text.ilike.%${term}%,content.ilike.%${term}%,text_chunk.ilike.%${term}%`)
            .join(',');
          
          chunkQuery = chunkQuery.or(orConditions).limit(50);
          
          const { data: textResults, error: textError } = await chunkQuery;
          
          if (!textError && textResults && textResults.length > 0) {
            console.log('[router] Text fallback A found', textResults.length, 'chunks');
            
            results = textResults.map((chunk: any) => {
              const doc = allProjectDocs.find((d: any) => d.item_id === chunk.item_id);
              return {
                ...chunk,
                file_name: doc?.file_name,
                projeto: doc?.projeto_guess,
                tipo_documento: doc?.tipo_documento,
                cliente: doc?.cliente_guess
              };
            });
            
            const uniqueItemIds = [...new Set(results.map(r => r.item_id))];
            matchingDocs = allProjectDocs.filter(d => uniqueItemIds.includes(d.item_id));
          }
        }
        
        // Strategy B: If still no results and we have project docs, do a broader content search
        if (results.length === 0 && allProjectDocs.length > 0) {
          console.log('[router] Trying broad content search in project documents');
          
          // Use first meaningful word as anchor
          const mainTerm = searchTerms[0] || searchQuery.slice(0, 20);
          
          const itemIdsArray = [...projectItemIds]; // SEM LIMITE - processa todos os documentos do projeto
          
          const { data: broadResults, error: broadError } = await bakeryClient
            .from('stg_chunks_embedded')
            .select('id, item_id, chunk_index, text_chunk, clean_text, content')
            .in('item_id', itemIdsArray)
            .or(`clean_text.ilike.%${mainTerm}%,content.ilike.%${mainTerm}%`)
            .limit(30);
          
          if (!broadError && broadResults && broadResults.length > 0) {
            console.log('[router] Broad search found', broadResults.length, 'chunks');
            
            results = broadResults.map((chunk: any) => {
              const doc = allProjectDocs.find((d: any) => d.item_id === chunk.item_id);
              return {
                ...chunk,
                file_name: doc?.file_name,
                projeto: doc?.projeto_guess,
                tipo_documento: doc?.tipo_documento,
                cliente: doc?.cliente_guess
              };
            });
            
            const uniqueItemIds = [...new Set(results.map(r => r.item_id))];
            matchingDocs = allProjectDocs.filter(d => uniqueItemIds.includes(d.item_id));
          }
        }
        
        // Strategy C: If STILL no results, search in file names for the topic
        if (results.length === 0 && allProjectDocs.length > 0) {
          console.log('[router] Trying file name search');
          
          const fileNameMatches = allProjectDocs.filter((doc: any) => {
            const fileName = (doc.file_name || '').toLowerCase();
            return searchTerms.some(term => fileName.includes(term));
          });
          
          if (fileNameMatches.length > 0) {
            console.log('[router] Found', fileNameMatches.length, 'documents by file name');
            matchingDocs = fileNameMatches;
            
            // Get some content from these documents
            const matchingItemIds = fileNameMatches.slice(0, 10).map((d: any) => d.item_id);
            
            const { data: contentSamples } = await bakeryClient
              .from('stg_chunks_embedded')
              .select('id, item_id, chunk_index, text_chunk, clean_text')
              .in('item_id', matchingItemIds)
              .limit(20);
            
            if (contentSamples) {
              results = contentSamples.map((chunk: any) => {
                const doc = fileNameMatches.find((d: any) => d.item_id === chunk.item_id);
                return {
                  ...chunk,
                  file_name: doc?.file_name,
                  projeto: doc?.projeto_guess,
                  tipo_documento: doc?.tipo_documento,
                  cliente: doc?.cliente_guess
                };
              });
            }
          }
        }
      }
      
      console.log('[router] Final search results:', results.length, 'chunks from', matchingDocs.length, 'documents');

      return { 
        success: true, 
        data: { 
          results, 
          searchQuery,
          matchingDocs,
          projectFilter: projectName,
          totalProjectDocuments: allProjectDocs.length
        },
        action: 'search'
      };
    }

    case 'general_question':
    default: {
      return { 
        success: true, 
        data: { isGeneralQuestion: true },
        action: 'general_question'
      };
    }
  }
}

async function generateResponse(
  query: string,
  intent: ClassifiedIntent,
  actionResult: { success: boolean; data: any; action: string },
  conversationHistory: Array<{ role: string; content: string }>,
  activeProject: string | null,
  globalStats: any,
  openAIKey: string
): Promise<string> {
  const { action, data, success } = actionResult;

  // Build context based on action result
  let contextForLLM = '';

  if (action === 'list_documents' && success) {
    const docs = data.documents || [];
    const totalProjectDocs = data.totalProjectDocuments || docs.length;
    const projectFilter = data.projectFilter;
    
    const docList = docs.map((d: any, i: number) => 
      `${i + 1}. ${d.file_name} (${d.tipo_documento || 'geral'})`
    ).join('\n');
    
    // Clarify the count to prevent LLM confusion
    const countInfo = projectFilter 
      ? `O projeto **${projectFilter}** possui **${totalProjectDocs} documentos** no total.`
      : `Encontrados **${totalProjectDocs} documentos** na base.`;
    
    contextForLLM = `## Listagem de Documentos

${countInfo}

${docs.length < totalProjectDocs 
  ? `Mostrando ${docs.length} documentos (de ${totalProjectDocs} disponíveis):`
  : `Todos os ${docs.length} documentos:`}

${docList}`;
  } else if (action === 'list_projects' && success) {
    const projects = data.projects || [];
    const projectList = projects.map((p: any, i: number) => 
      `${i + 1}. **${p.project_name}** - Cliente: ${p.client_name || 'N/A'} (${p.document_count || 0} documentos)`
    ).join('\n');
    
    contextForLLM = `## Projetos Encontrados na Base (${projects.length} total)

IMPORTANTE: Liste APENAS os projetos abaixo. NÃO invente projetos que não estão nesta lista.

${projectList}`;
  } else if ((action === 'read_document' || action === 'summarize_document') && success) {
    const doc = data.document;
    const content = data.fullContent || 'Conteúdo não disponível';
    const truncatedContent = content.slice(0, 25000);
    
    contextForLLM = `## Documento: ${doc.file_name}

**Tipo:** ${doc.tipo_documento || 'Geral'}
**Projeto:** ${doc.projeto_guess || 'N/A'}
**Cliente:** ${doc.cliente_guess || 'N/A'}
**Palavras:** ${doc.word_count || 'N/A'}

### Conteúdo:
${truncatedContent}${content.length > 25000 ? '\n\n[... conteúdo truncado ...]' : ''}`;
  } else if (action === 'count' && success) {
    contextForLLM = `## Contagem de Documentos

**Total:** ${data.totalDocuments} documentos
${activeProject ? `**Projeto selecionado:** ${activeProject}` : ''}`;
  } else if (action === 'search' && success) {
    const results = data.results || [];
    const matchingDocs = data.matchingDocs || [];
    const totalProjectDocs = data.totalProjectDocuments || 0;
    
    // List unique documents found
    const uniqueDocs = matchingDocs.length > 0 
      ? matchingDocs 
      : [...new Map(results.map((r: any) => [r.item_id, r])).values()];
    
    const docList = uniqueDocs.map((d: any, i: number) => 
      `${i + 1}. **${d.file_name}** (${d.tipo_documento || 'geral'})`
    ).join('\n');
    
    const formattedResults = results.slice(0, 10).map((r: any, i: number) => 
      `### Trecho ${i + 1} - ${r.file_name || 'Documento'}
${(r.text_chunk || r.clean_text || r.content || '').slice(0, 1000)}${(r.text_chunk || r.clean_text || r.content || '').length > 1000 ? '...' : ''}`
    ).join('\n\n');
    
    // Build context with clear messaging
    let searchContext = `## Busca: "${data.searchQuery}"
${data.projectFilter ? `**Projeto:** ${data.projectFilter} (${totalProjectDocs} documentos no projeto)` : ''}

`;

    if (uniqueDocs.length > 0) {
      searchContext += `### Documentos Encontrados com o Tema (${uniqueDocs.length}):
${docList}

### Trechos de Conteúdo Relevantes:
${formattedResults || 'Trechos disponíveis nos documentos listados.'}`;
    } else {
      searchContext += `### Resultado da Busca:
**Nenhum documento foi encontrado** contendo o termo "${data.searchQuery}" no projeto ${data.projectFilter || 'selecionado'}.

**Sugestões para o usuário:**
- O termo pode estar escrito de forma diferente nos documentos
- Tente usar sinônimos ou termos relacionados
- Verifique se o tema está de fato documentado neste projeto`;
    }
    
    contextForLLM = searchContext;
  } else if (!success) {
    contextForLLM = `## Erro na Operação

${data}`;
  }

  // Generate response with context
  const systemPrompt = `Você é um assistente especializado da base de conhecimento "The Bakery", uma consultoria de inovação.

## REGRA CRÍTICA - ANTI-ALUCINAÇÃO
**NUNCA invente ou fabrique dados.** Você só pode mencionar projetos, documentos e informações que estão EXPLICITAMENTE listados no CONTEXTO ATUAL abaixo.
Se o usuário perguntar sobre algo que não está no contexto, diga claramente: "Não encontrei informações sobre isso na base de dados."

## SUAS CAPACIDADES
- Listar documentos e projetos REAIS da base
- Ler e resumir documentos específicos
- Buscar informações em toda a base
- Responder perguntas sobre os documentos

## REGRAS
1. Responda SEMPRE em Português (Brasil)
2. Use formatação Markdown (títulos, listas, negrito)
3. Seja conversacional e natural
4. Se for pedido um resumo, estruture com: Resumo Executivo, Pontos-Chave, Números/Datas importantes, Próximos Passos
5. Cite os nomes dos documentos quando relevante
6. **Se não encontrar a informação, diga claramente - NUNCA invente**
7. Quando listar projetos, use APENAS os projetos do contexto abaixo
8. **CONTAGEM DE DOCUMENTOS**: Use APENAS os números fornecidos no CONTEXTO ESPECÍFICO abaixo. IGNORE qualquer "total geral" se o usuário perguntar sobre um projeto específico.

## CONTEXTO ATUAL
${activeProject ? `**Projeto Selecionado:** ${activeProject}` : 'Nenhum projeto selecionado'}
${!activeProject && globalStats?.totalDocuments ? `**Total geral de documentos na base (todos os projetos):** ${globalStats.totalDocuments}` : ''}
${activeProject && globalStats?.selectedProjectStats?.documentCount ? `**Total de documentos do projeto ${activeProject}:** ${globalStats.selectedProjectStats.documentCount}` : ''}

${contextForLLM}`;

  const messages: Array<{ role: string; content: string }> = [
    { role: 'system', content: systemPrompt }
  ];

  // Add conversation history
  if (conversationHistory && conversationHistory.length > 0) {
    conversationHistory.slice(-6).forEach((msg) => {
      messages.push({
        role: msg.role === 'user' ? 'user' : 'assistant',
        content: msg.content.slice(0, 1000)
      });
    });
  }

  messages.push({ role: 'user', content: query });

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
    console.error('[router] Response generation error:', response.status);
    return 'Desculpe, ocorreu um erro ao gerar a resposta. Tente novamente.';
  }

  const responseData = await response.json();
  return responseData.choices[0]?.message?.content || 'Não foi possível gerar uma resposta.';
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const { 
      query,
      conversationHistory = [],
      activeProject = null,
      globalStats = null
    } = await req.json();

    if (!query || typeof query !== 'string') {
      return new Response(
        JSON.stringify({ success: false, error: 'Query is required' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const openAIKey = Deno.env.get('OPENAI_API_KEY');
    const bakeryUrl = Deno.env.get('BAKERY_SUPABASE_URL');
    const bakeryKey = Deno.env.get('BAKERY_SUPABASE_SERVICE_KEY');

    if (!openAIKey || !bakeryUrl || !bakeryKey) {
      console.error('[router] Missing environment variables');
      return new Response(
        JSON.stringify({ success: false, error: 'Server configuration error' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const bakeryClient = createClient(bakeryUrl, bakeryKey);

    console.log('[router] Processing query:', query.slice(0, 100));

    // Step 1: Classify intent using LLM
    const classifiedIntent = await classifyIntent(query, conversationHistory, openAIKey);
    
    console.log('[router] Intent:', classifiedIntent.intent, 'Confidence:', classifiedIntent.confidence);

    // Step 2: Execute the appropriate action
    const actionResult = await executeAction(classifiedIntent, activeProject, bakeryClient, openAIKey);
    
    console.log('[router] Action result:', actionResult.action, actionResult.success);

    // Step 3: Generate natural language response
    const response = await generateResponse(
      query,
      classifiedIntent,
      actionResult,
      conversationHistory,
      activeProject,
      globalStats,
      openAIKey
    );

    return new Response(
      JSON.stringify({
        success: true,
        response,
        intent: classifiedIntent.intent,
        confidence: classifiedIntent.confidence,
        actionExecuted: actionResult.action,
        actionSuccess: actionResult.success
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );

  } catch (error) {
    console.error('[router] Error:', error);
    return new Response(
      JSON.stringify({ 
        success: false, 
        error: error instanceof Error ? error.message : 'Internal error' 
      }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
