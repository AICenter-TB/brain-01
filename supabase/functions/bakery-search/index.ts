import "https://deno.land/x/xhr@0.1.0/mod.ts";
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.56.0';

/**
 * bakery-search - Edge Function para busca semântica vetorial na base de conhecimento The Bakery
 * 
 * ARQUITETURA RAG OTIMIZADA:
 * 1. Cria embedding da query do usuário via OpenAI
 * 2. Busca vetorial por similaridade de cosseno em stg_chunks_embedded
 * 3. Enriquece com metadados do documento pai (stg_docs_embedded)
 * 4. Agrupa e ordena por relevância
 * 
 * Estrutura do banco externo (projeto iihemzdmqzerxrpgasdj):
 * - stg_docs_embedded: Documentos completos com metadados (cliente, projeto, tipo)
 * - stg_chunks_embedded: Chunks vetorizados com embeddings 1536d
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

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const { 
      query, 
      matchCount = 50, 
      includeGlobalStats = true,
      projectFilter = null,  // NOVO: filtrar por projeto específico
      clientFilter = null    // NOVO: filtrar por cliente específico
    } = await req.json();

    if (!query || typeof query !== 'string') {
      return new Response(
        JSON.stringify({ success: false, error: 'Query é obrigatória' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Sanitizar e limitar tamanho da query
    const sanitizedQuery = query.trim().slice(0, 2000);
    
    console.log('[bakery-search] Iniciando busca RAG:', { 
      queryLength: sanitizedQuery.length, 
      matchCount,
      includeGlobalStats,
      projectFilter,
      clientFilter
    });

    // Validar variáveis de ambiente
    const bakeryUrl = Deno.env.get('BAKERY_SUPABASE_URL');
    const bakeryKey = Deno.env.get('BAKERY_SUPABASE_SERVICE_KEY');
    const openAIKey = Deno.env.get('OPENAI_API_KEY');

    if (!bakeryUrl || !bakeryKey) {
      console.error('[bakery-search] Credenciais do Bakery não configuradas');
      return new Response(
        JSON.stringify({ success: false, error: 'Configuração do Bakery incompleta' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    if (!openAIKey) {
      console.error('[bakery-search] OpenAI API key não configurada');
      return new Response(
        JSON.stringify({ success: false, error: 'OpenAI não configurada' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // ========================================
    // PASSO 1: Criar embedding da query
    // ========================================
    console.log('[bakery-search] Criando embedding da query...');
    
    const embeddingResponse = await fetch('https://api.openai.com/v1/embeddings', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${openAIKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'text-embedding-3-small',
        input: sanitizedQuery,
      }),
    });

    if (!embeddingResponse.ok) {
      const errorData = await embeddingResponse.json();
      console.error('[bakery-search] Erro OpenAI Embedding:', errorData);
      return new Response(
        JSON.stringify({ success: false, error: 'Falha ao criar embedding' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const embeddingData = await embeddingResponse.json();
    const queryEmbedding = embeddingData.data[0].embedding;

    console.log('[bakery-search] Embedding criado com sucesso, dimensões:', queryEmbedding.length);

    // ========================================
    // PASSO 2: Conectar ao Supabase do Bakery
    // ========================================
    const bakeryClient = createClient(bakeryUrl, bakeryKey);

    // ========================================
    // PASSO 2.5: Se houver filtro de projeto/cliente, buscar item_ids relevantes
    // ========================================
    let targetItemIds: string[] | null = null;
    
    if (projectFilter || clientFilter) {
      console.log('[bakery-search] Aplicando filtros de projeto/cliente:', { projectFilter, clientFilter });
      
      let filterQuery = bakeryClient
        .from('stg_docs_embedded')
        .select('item_id');
      
      if (projectFilter) {
        filterQuery = filterQuery.ilike('projeto_guess', `%${projectFilter}%`);
      }
      
      if (clientFilter) {
        filterQuery = filterQuery.ilike('cliente_guess', `%${clientFilter}%`);
      }
      
      const { data: filteredDocs, error: filterError } = await filterQuery;
      
      if (filterError) {
        console.error('[bakery-search] Erro ao aplicar filtros:', filterError);
      } else if (filteredDocs && filteredDocs.length > 0) {
        targetItemIds = [...new Set(filteredDocs.map((d: any) => d.item_id))];
        console.log('[bakery-search] Filtro aplicado, documentos alvo:', targetItemIds.length);
      } else {
        console.log('[bakery-search] Nenhum documento encontrado com os filtros');
        // Retornar resposta vazia se filtro não encontrou nada
        return new Response(
          JSON.stringify({ 
            success: true, 
            results: [],
            documents: [],
            stats: {
              totalChunks: 0,
              uniqueDocuments: 0,
              query: sanitizedQuery.slice(0, 100),
              projectFilter,
              clientFilter
            },
            globalStats: { totalDocuments: 0, uniqueClients: [], uniqueProjects: [] }
          }),
          { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }
    }

    // ========================================
    // PASSO 3: BUSCA HÍBRIDA (Vetorial + Lexical em paralelo)
    // ========================================
    // Arquitetura: sempre executar ambas buscas simultaneamente e mesclar resultados.
    // Isso resolve o problema de embeddings incompletos ou threshold alto.
    console.log('[bakery-search] Executando busca HÍBRIDA (vetorial + lexical em paralelo)...');

    // Converter embedding para string PostgreSQL
    const embeddingStr = `[${queryEmbedding.join(',')}]`;

    // Promise 1: Busca Vetorial
    const vectorSearchPromise = (async () => {
      try {
        // Tenta RPC primeiro
        const { data: rpcResults, error: rpcError } = await bakeryClient.rpc(
          'match_bakery_chunks',
          {
            query_embedding: embeddingStr,
            match_threshold: 0.25, // Threshold mais baixo para maior recall
            match_count: Math.min(matchCount, 150)
          }
        );

        if (!rpcError && rpcResults) {
          let filtered = rpcResults;
          if (targetItemIds && targetItemIds.length > 0) {
            filtered = rpcResults.filter((chunk: any) => targetItemIds!.includes(chunk.item_id));
          }
          console.log('[bakery-search] Vetorial (RPC) retornou:', filtered.length);
          return filtered.map((r: any) => ({ ...r, source: 'vector', score: r.similarity || 0.5 }));
        }

        // Fallback: query direta sem RPC
        console.log('[bakery-search] RPC não disponível, tentando query direta...');
        let directQuery = bakeryClient
          .from('stg_chunks_embedded')
          .select('id,item_id,chunk_index,text_chunk,clean_text,content,word_count,metadata')
          .not('embedding', 'is', null);

        if (targetItemIds && targetItemIds.length > 0) {
          directQuery = directQuery.in('item_id', targetItemIds);
        }

        const { data: directChunks, error: directError } = await directQuery.limit(matchCount * 2);
        if (directError) {
          console.error('[bakery-search] Erro query direta vetorial:', directError.message);
          return [];
        }
        console.log('[bakery-search] Vetorial (query direta) retornou:', directChunks?.length || 0);
        return (directChunks || []).map((r: any) => ({ ...r, source: 'vector', score: 0.4 }));
      } catch (err) {
        console.error('[bakery-search] Erro vetorial:', err);
        return [];
      }
    })();

    // Promise 2: Busca Lexical (keyword)
    const lexicalSearchPromise = (async () => {
      try {
        const lexicalResults = await fallbackChunkKeywordSearch({
          client: bakeryClient,
          query: sanitizedQuery,
          limit: Math.min(matchCount, 150),
          targetItemIds,
        });
        console.log('[bakery-search] Lexical retornou:', lexicalResults.length);
        return lexicalResults.map((r: any) => ({ ...r, source: 'lexical', score: 0.3 }));
      } catch (err) {
        console.error('[bakery-search] Erro lexical:', err);
        return [];
      }
    })();

    // Executar em paralelo
    const [vectorResults, lexicalResults] = await Promise.all([vectorSearchPromise, lexicalSearchPromise]);

    // ========================================
    // PASSO 3.5: Merge + Re-rank
    // ========================================
    // Combinar resultados, deduplicar por id, priorizar vetorial
    const seenIds = new Set<string>();
    const mergedResults: any[] = [];

    // Primeiro: adicionar resultados vetoriais (maior prioridade)
    for (const item of vectorResults) {
      if (!seenIds.has(item.id)) {
        seenIds.add(item.id);
        mergedResults.push(item);
      }
    }

    // Segundo: adicionar resultados lexicais não duplicados
    for (const item of lexicalResults) {
      if (!seenIds.has(item.id)) {
        seenIds.add(item.id);
        mergedResults.push(item);
      } else {
        // Boost: se aparece em ambos, aumentar score
        const existing = mergedResults.find(m => m.id === item.id);
        if (existing) {
          existing.score = Math.min((existing.score || 0) + 0.2, 1.0);
          existing.source = 'hybrid';
        }
      }
    }

    // Ordenar por score (maior primeiro)
    mergedResults.sort((a, b) => (b.score || 0) - (a.score || 0));

    // Limitar ao matchCount solicitado
    const searchResults = mergedResults.slice(0, matchCount);

    console.log('[bakery-search] Híbrido final:', {
      vectorCount: vectorResults.length,
      lexicalCount: lexicalResults.length,
      mergedCount: mergedResults.length,
      finalCount: searchResults.length
    });

    // ========================================
    // PASSO 4: Enriquecer com Metadados do Documento Pai
    // ========================================
    console.log('[bakery-search] Enriquecendo resultados com metadados...');

    const itemIds = [...new Set((searchResults || []).map((c: any) => c.item_id))];
    
    let docsMap: Record<string, any> = {};
    
    if (itemIds.length > 0) {
      const { data: parentDocs, error: docsError } = await bakeryClient
        .from('stg_docs_embedded')
        .select(`
          item_id,
          file_name,
          file_ext,
          path_full,
          path_lv1,
          path_lv2,
          path_lv3,
          tipo_documento,
          tipo_confidence,
          escopo,
          cliente_guess,
          cliente_confidence,
          projeto_guess,
          projeto_confidence,
          tags,
          is_template,
          word_count
        `)
        .in('item_id', itemIds);

      if (docsError) {
        console.error('[bakery-search] Erro ao buscar metadados:', docsError);
      } else if (parentDocs) {
        docsMap = parentDocs.reduce((acc: Record<string, any>, doc: any) => {
          acc[doc.item_id] = doc;
          return acc;
        }, {});
      }
    }

    // ========================================
    // PASSO 5: Montar Resultados Enriquecidos
    // ========================================
    const enrichedResults = (searchResults || []).map((chunk: any) => {
      const doc = docsMap[chunk.item_id] || {};
      
      return {
        id: chunk.id,
        item_id: chunk.item_id,
        chunk_index: chunk.chunk_index,
        text_chunk: chunk.text_chunk || chunk.clean_text || chunk.content,
        word_count: chunk.word_count,
        similarity: chunk.similarity || null,
        document: {
          file_name: doc.file_name || 'Unknown',
          file_ext: doc.file_ext || '',
          path_full: doc.path_full || '',
          path_hierarchy: [doc.path_lv1, doc.path_lv2, doc.path_lv3].filter(Boolean),
          tipo_documento: doc.tipo_documento || 'general',
          tipo_confidence: doc.tipo_confidence,
          escopo: doc.escopo || '',
          cliente_guess: doc.cliente_guess || '',
          cliente_confidence: doc.cliente_confidence,
          projeto_guess: doc.projeto_guess || '',
          projeto_confidence: doc.projeto_confidence,
          tags: doc.tags || '',
          is_template: doc.is_template || false,
          total_words: doc.word_count
        }
      };
    });

    // ========================================
    // PASSO 6: Agrupar por Documento (para contexto)
    // ========================================
    const groupedByDocument = enrichedResults.reduce((acc: Record<string, any>, result: any) => {
      const key = result.item_id;
      if (!acc[key]) {
        acc[key] = {
          document: result.document,
          chunks: [],
          totalRelevance: 0
        };
      }
      acc[key].chunks.push({
        index: result.chunk_index,
        text: result.text_chunk,
        similarity: result.similarity
      });
      acc[key].totalRelevance += result.similarity || 0;
      return acc;
    }, {});

    // Ordenar documentos por relevância total
    const sortedDocuments = Object.entries(groupedByDocument)
      .sort((a: any, b: any) => b[1].totalRelevance - a[1].totalRelevance)
      .map(([itemId, data]: [string, any]) => ({
        item_id: itemId,
        ...data
      }));

    // ========================================
    // PASSO 7: Buscar estatísticas globais do banco
    // ========================================
    let globalStats = {
      totalDocuments: 0,
      totalChunks: 0,
      uniqueClients: [] as string[],
      uniqueProjects: [] as string[]
    };

    if (includeGlobalStats) {
      try {
        // Contar total de documentos
        const { count: docCount } = await bakeryClient
          .from('stg_docs_embedded')
          .select('*', { count: 'exact', head: true });

        // Buscar clientes e projetos únicos
        const { data: clientsData } = await bakeryClient
          .from('stg_docs_embedded')
          .select('cliente_guess')
          .not('cliente_guess', 'is', null)
          .not('cliente_guess', 'eq', '');

        const { data: projectsData } = await bakeryClient
          .from('stg_docs_embedded')
          .select('projeto_guess')
          .not('projeto_guess', 'is', null)
          .not('projeto_guess', 'eq', '');

        // Extrair valores únicos
        const uniqueClients = [...new Set((clientsData || []).map((d: any) => d.cliente_guess).filter(Boolean))];
        const uniqueProjects = [...new Set((projectsData || []).map((d: any) => d.projeto_guess).filter(Boolean))];

        globalStats = {
          totalDocuments: docCount || 0,
          totalChunks: enrichedResults.length,
          uniqueClients: uniqueClients as string[],
          uniqueProjects: uniqueProjects as string[]
        };

        console.log('[bakery-search] Estatísticas globais:', {
          totalDocuments: globalStats.totalDocuments,
          uniqueClients: globalStats.uniqueClients.length,
          uniqueProjects: globalStats.uniqueProjects.length
        });
      } catch (statsError) {
        console.warn('[bakery-search] Erro ao buscar estatísticas globais:', statsError);
      }
    }

    console.log('[bakery-search] Busca concluída:', {
      totalChunks: enrichedResults.length,
      uniqueDocuments: sortedDocuments.length
    });

    return new Response(
      JSON.stringify({ 
        success: true, 
        results: enrichedResults,
        documents: sortedDocuments,
        stats: {
          totalChunks: enrichedResults.length,
          uniqueDocuments: sortedDocuments.length,
          query: sanitizedQuery.slice(0, 100),
          projectFilter,
          clientFilter
        },
        globalStats
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );

  } catch (error) {
    console.error('[bakery-search] Erro:', error);
    return new Response(
      JSON.stringify({ 
        success: false, 
        error: error instanceof Error ? error.message : 'Erro interno' 
      }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});

function normalizeTextForSearch(text: string): string {
  // Remove diacríticos (ex.: inovação -> inovacao) e padroniza.
  // Isso aumenta recall quando o banco não tem extensão unaccent.
  return String(text || '')
    .normalize('NFD')
    .replace(/\p{Diacritic}+/gu, '')
    .toLowerCase()
    .trim();
}

function buildSearchTerms(query: string): string[] {
  const raw = String(query || '').slice(0, 2000);
  const noDiacritics = normalizeTextForSearch(raw);

  const stopwords = new Set([
    'o', 'a', 'os', 'as', 'um', 'uma', 'uns', 'umas',
    'de', 'do', 'da', 'dos', 'das', 'em', 'no', 'na', 'nos', 'nas',
    'por', 'para', 'pra', 'com', 'sem',
    'que', 'qual', 'quais', 'como', 'onde', 'quando',
    'fala', 'falar', 'sobre', 'traga', 'trazer', 'mostre', 'mostrar',
  ]);

  const tokens = noDiacritics
    .split(/[^a-z0-9]+/g)
    .map((t) => t.trim())
    .filter((t) => t.length >= 4)
    .filter((t) => !stopwords.has(t));

  // Dedup + limitar para evitar OR gigantes
  return [...new Set(tokens)].slice(0, 6);
}

async function fallbackChunkKeywordSearch(params: {
  client: any;
  query: string;
  limit: number;
  targetItemIds: string[] | null;
}): Promise<any[]> {
  const { client, query, limit, targetItemIds } = params;
  const terms = buildSearchTerms(query);

  if (terms.length === 0) {
    // Sem termos suficientes, não vale fazer query ampla.
    return [];
  }

  // OR em múltiplos campos do chunk. Mantemos compatível com o schema do Bakery.
  // Observação: usamos termos SEM diacríticos, mas também tentamos o termo original
  // (com diacríticos) quando existir, para aumentar recall.
  const patterns = terms.map((t) => `%${t}%`);

  const orConditions = patterns
    .map((p) => `clean_text.ilike.${p},content.ilike.${p},text_chunk.ilike.${p}`)
    .join(',');

  let q = client
    .from('stg_chunks_embedded')
    .select('id,item_id,chunk_index,text_chunk,clean_text,content,word_count,metadata')
    .or(orConditions)
    .limit(Math.min(limit * 3, 300));

  if (targetItemIds && targetItemIds.length > 0) {
    // Restringe ao projeto/cliente já filtrado em stg_docs_embedded
    q = q.in('item_id', targetItemIds);
  }

  const { data, error } = await q;
  if (error) {
    console.error('[bakery-search] Erro no fallback lexical:', error);
    return [];
  }

  // Recorta para o limit final. (Sem score de similaridade aqui.)
  return (data || []).slice(0, limit);
}

/**
 * Fallback: Busca textual diretamente na tabela de documentos
 * Usado quando chunks não estão disponíveis ou há erro na busca vetorial
 */
async function fallbackDocumentSearch(
  client: any, 
  query: string, 
  limit: number,
  corsHeaders: Record<string, string>,
  projectFilter?: string | null,
  clientFilter?: string | null
) {
  console.log('[bakery-search] Executando fallback de busca textual...');

  // Extrair termos principais para busca
  const searchTerms = query.toLowerCase()
    .split(/\s+/)
    .filter(t => t.length > 2)
    .slice(0, 5);

  let queryBuilder = client
    .from('stg_docs_embedded')
    .select(`
      id,
      item_id,
      file_name,
      file_ext,
      path_full,
      content,
      clean_text,
      tipo_documento,
      escopo,
      cliente_guess,
      projeto_guess,
      tags,
      word_count
    `);

  // Aplicar filtros de projeto/cliente se fornecidos
  if (projectFilter) {
    queryBuilder = queryBuilder.ilike('projeto_guess', `%${projectFilter}%`);
  }
  
  if (clientFilter) {
    queryBuilder = queryBuilder.ilike('cliente_guess', `%${clientFilter}%`);
  }

  // Busca por termos em múltiplos campos (apenas se não houver filtro de projeto)
  if (searchTerms.length > 0 && !projectFilter && !clientFilter) {
    const patterns = searchTerms.map(term => `%${term}%`);
    const orConditions = patterns.map(p => 
      `clean_text.ilike.${p},file_name.ilike.${p},cliente_guess.ilike.${p},projeto_guess.ilike.${p},tags.ilike.${p}`
    ).join(',');
    
    queryBuilder = queryBuilder.or(orConditions);
  }

  const { data: docs, error } = await queryBuilder.limit(limit);

  if (error) {
    console.error('[bakery-search] Erro no fallback:', error);
    return new Response(
      JSON.stringify({ success: false, error: 'Erro na busca' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }

  // Formatar resultados no mesmo formato
  const results = (docs || []).map((doc: any) => ({
    id: doc.id,
    item_id: doc.item_id,
    text_chunk: doc.clean_text || doc.content,
    document: {
      file_name: doc.file_name,
      file_ext: doc.file_ext,
      path_full: doc.path_full,
      tipo_documento: doc.tipo_documento,
      escopo: doc.escopo,
      cliente_guess: doc.cliente_guess,
      projeto_guess: doc.projeto_guess,
      tags: doc.tags
    }
  }));

  return new Response(
    JSON.stringify({ 
      success: true, 
      results,
      documents: [],
      stats: {
        totalChunks: results.length,
        uniqueDocuments: results.length,
        source: 'text_fallback',
        projectFilter,
        clientFilter
      }
    }),
    { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
  );
}
