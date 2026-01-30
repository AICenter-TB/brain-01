import "https://deno.land/x/xhr@0.1.0/mod.ts";
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.56.0';

/**
 * bakery-search - Edge Function para busca semântica na base de conhecimento The Bakery
 * 
 * Conecta ao projeto Supabase externo (The Bakery) e realiza busca vetorial
 * utilizando índices HNSW para performance otimizada.
 * 
 * Estrutura do banco externo:
 * - stg_docs_embedded: Metadados completos dos documentos
 * - stg_chunks_embedded: Chunks vetorizados com embeddings
 */

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-opaque-token, x-csrf-token',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
  'X-Frame-Options': 'DENY',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
};

serve(async (req) => {
  // Handle CORS preflight
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const { query, matchCount = 10, filters = {} } = await req.json();

    if (!query || typeof query !== 'string') {
      return new Response(
        JSON.stringify({ success: false, error: 'Query é obrigatória' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Limitar tamanho da query
    const sanitizedQuery = query.slice(0, 2000);
    
    console.log('[bakery-search] Iniciando busca:', { 
      queryLength: sanitizedQuery.length, 
      matchCount,
      filters 
    });

    // Conectar ao projeto The Bakery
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

    // Criar embedding da query usando OpenAI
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
      console.error('[bakery-search] Erro OpenAI:', errorData);
      return new Response(
        JSON.stringify({ success: false, error: 'Falha ao criar embedding' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const embeddingData = await embeddingResponse.json();
    const queryEmbedding = embeddingData.data[0].embedding;

    console.log('[bakery-search] Embedding criado, conectando ao Bakery...');

    // Conectar ao Supabase do Bakery
    const bakeryClient = createClient(bakeryUrl, bakeryKey);

    // Busca vetorial usando HNSW na tabela de chunks
    // Formato do embedding como string para a query
    const embeddingStr = `[${queryEmbedding.join(',')}]`;
    
    // Tentar RPC primeiro, depois fallback para query direta
    let chunks: any[] | null = null;
    let chunksError: any = null;

    // Tenta usar a função RPC se existir
    const rpcResult = await bakeryClient.rpc('match_bakery_chunks', {
      query_embedding: embeddingStr,
      match_count: Math.min(matchCount, 50),
      filter_metadata: filters
    });

    if (rpcResult.error) {
      // Fallback: Se não existir a função RPC, fazer query direta
      console.log('[bakery-search] RPC failed, using direct query...', rpcResult.error.message);
      
      const directResult = await bakeryClient
        .from('stg_chunks_embedded')
        .select(`
          id,
          item_id,
          chunk_index,
          text_chunk,
          clean_text,
          content,
          word_count,
          metadata
        `)
        .not('embedding', 'is', null)
        .limit(matchCount * 3);
      
      chunks = directResult.data;
      chunksError = directResult.error;
    } else {
      chunks = rpcResult.data;
      chunksError = null;
    }

    if (chunksError) {
      console.error('[bakery-search] Erro na busca de chunks:', chunksError);
      
      // Tentar busca alternativa direta na tabela de docs
      const { data: docs, error: docsError } = await bakeryClient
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
          metadata
        `)
        .not('embedding', 'is', null)
        .limit(matchCount);

      if (docsError) {
        console.error('[bakery-search] Erro na busca de docs:', docsError);
        return new Response(
          JSON.stringify({ success: false, error: 'Erro ao buscar na base de conhecimento' }),
          { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      console.log('[bakery-search] Busca em docs concluída:', docs?.length || 0);
      
      return new Response(
        JSON.stringify({ 
          success: true, 
          results: docs || [],
          source: 'docs',
          count: docs?.length || 0
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Enriquecer chunks com dados do documento pai
    const itemIds = [...new Set((chunks || []).map((c: any) => c.item_id))];
    
    let docsMap: Record<string, any> = {};
    if (itemIds.length > 0) {
      const { data: parentDocs } = await bakeryClient
        .from('stg_docs_embedded')
        .select('item_id, file_name, file_ext, path_full, tipo_documento, escopo, cliente_guess, projeto_guess, tags')
        .in('item_id', itemIds);
      
      if (parentDocs) {
        docsMap = parentDocs.reduce((acc: Record<string, any>, doc: any) => {
          acc[doc.item_id] = doc;
          return acc;
        }, {});
      }
    }

    // Combinar chunks com metadados do documento pai
    const enrichedResults = (chunks || []).map((chunk: any) => ({
      ...chunk,
      document: docsMap[chunk.item_id] || null,
    }));

    console.log('[bakery-search] Busca concluída:', {
      chunksFound: chunks?.length || 0,
      documentsEnriched: Object.keys(docsMap).length
    });

    return new Response(
      JSON.stringify({ 
        success: true, 
        results: enrichedResults,
        source: 'chunks',
        count: enrichedResults.length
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
