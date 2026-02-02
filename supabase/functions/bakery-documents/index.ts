import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.56.0';

/**
 * bakery-documents - Edge Function para listar documentos de um projeto
 * 
 * OBJETIVO:
 * Permitir listagem paginada de documentos com metadados completos,
 * incluindo ordenação por data, nome ou tipo.
 * 
 * ENDPOINTS:
 * - action: "list" - Lista documentos com filtros
 * - action: "recent" - Retorna os N documentos mais recentes
 * - action: "stats" - Retorna estatísticas do projeto
 * - action: "read" - Lê conteúdo completo de um documento
 * - action: "date_ranges" - Retorna períodos de data disponíveis (para fluxo guiado)
 * - action: "by_date" - Busca documentos por período de data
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

interface DocumentListParams {
  action: 'list' | 'recent' | 'stats' | 'read' | 'read_full' | 'date_ranges' | 'by_date' | 'semantic' | 'test_table' | 'test_rpc';
  projectFilter?: string | null;
  clientFilter?: string | null;
  typeFilter?: string | null;
  sortBy?: 'created_at' | 'file_name' | 'word_count' | 'tipo_documento';
  sortOrder?: 'asc' | 'desc';
  page?: number;
  pageSize?: number;
  limit?: number;
  // Para action: 'read' ou 'read_full'
  fileName?: string;
  itemId?: string;
  // Para action: 'by_date'
  dateRange?: 'last_30' | 'last_90' | 'last_180' | 'last_365' | 'year' | 'all';
  year?: number;
  // Para action: 'semantic' - busca por assunto nos chunks
  semanticQuery?: string;
  // Para action: 'test_table' e 'test_rpc'
  table?: string;
  rpc_name?: string;
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const params: DocumentListParams = await req.json();
    const { 
      action = 'list',
      projectFilter = null,
      clientFilter = null,
      typeFilter = null,
      sortBy = 'created_at',
      sortOrder = 'desc',
      page = 1,
      pageSize = 50,
      limit = 10,
      fileName = null,
      itemId = null,
      dateRange = null,
      year = null
    } = params;

    console.log('[bakery-documents] Request:', { action, projectFilter, clientFilter, typeFilter, sortBy, sortOrder, page, pageSize, fileName, itemId, dateRange, year });

    // Validar variáveis de ambiente
    const bakeryUrl = Deno.env.get('BAKERY_SUPABASE_URL');
    const bakeryKey = Deno.env.get('BAKERY_SUPABASE_SERVICE_KEY');

    if (!bakeryUrl || !bakeryKey) {
      console.error('[bakery-documents] Credenciais do Bakery não configuradas');
      return new Response(
        JSON.stringify({ success: false, error: 'Configuração do Bakery incompleta' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const bakeryClient = createClient(bakeryUrl, bakeryKey);

    // ========================================
    // ACTION: TEST_TABLE - Testar contagem e amostra de tabelas
    // ========================================
    if (action === 'test_table') {
      const tableName = params.table || 'stg_docs_embedded';
      console.log('[bakery-documents] Testando tabela:', tableName);
      
      try {
        // Contar registros
        const { count, error: countError } = await bakeryClient
          .from(tableName)
          .select('*', { count: 'exact', head: true });

        if (countError) {
          console.error('[bakery-documents] Erro ao contar:', countError);
          return new Response(
            JSON.stringify({ 
              success: false, 
              error: countError.message,
              table: tableName
            }),
            { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          );
        }

        // Buscar amostra
        const { data: sample, error: sampleError } = await bakeryClient
          .from(tableName)
          .select('*')
          .limit(3);

        if (sampleError) {
          console.error('[bakery-documents] Erro ao buscar amostra:', sampleError);
        }

        return new Response(
          JSON.stringify({
            success: true,
            action: 'test_table',
            table: tableName,
            count: count || 0,
            sample: sample || [],
            columns: sample && sample.length > 0 ? Object.keys(sample[0]) : []
          }),
          { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      } catch (err) {
        console.error('[bakery-documents] Erro ao testar tabela:', err);
        return new Response(
          JSON.stringify({ 
            success: false, 
            error: err instanceof Error ? err.message : 'Erro desconhecido',
            table: tableName
          }),
          { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }
    }

    // ========================================
    // ACTION: TEST_RPC - Testar funções RPC
    // ========================================
    if (action === 'test_rpc') {
      const rpcName = params.rpc_name || 'match_bakery_chunks';
      console.log('[bakery-documents] Testando RPC:', rpcName);
      
      try {
        // Criar um embedding de teste (zeros)
        const testEmbedding = new Array(1536).fill(0);
        testEmbedding[0] = 0.1; // Pequeno valor para evitar zero absoluto

        let rpcResult;
        let resultCount = 0;

        if (rpcName === 'match_bakery_chunks') {
          const { data, error } = await bakeryClient.rpc('match_bakery_chunks', {
            query_embedding: testEmbedding,
            match_threshold: 0.0, // Baixo threshold para teste
            match_count: 5
          });
          
          if (error) throw error;
          rpcResult = data;
          resultCount = data?.length || 0;
        } else if (rpcName === 'hybrid_search_chunks') {
          const { data, error } = await bakeryClient.rpc('hybrid_search_chunks', {
            query_embedding: testEmbedding,
            query_text: 'teste',
            match_threshold: 0.0,
            match_count: 5
          });
          
          if (error) throw error;
          rpcResult = data;
          resultCount = data?.length || 0;
        } else {
          return new Response(
            JSON.stringify({ 
              success: false, 
              error: `RPC não suportada para teste: ${rpcName}`,
              available_rpcs: ['match_bakery_chunks', 'hybrid_search_chunks']
            }),
            { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          );
        }

        return new Response(
          JSON.stringify({
            success: true,
            action: 'test_rpc',
            rpc_name: rpcName,
            result_count: resultCount,
            sample: rpcResult?.slice(0, 2) || [],
            note: 'RPC executada com embedding de teste (valores baixos de similaridade esperados)'
          }),
          { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      } catch (err) {
        console.error('[bakery-documents] Erro ao testar RPC:', err);
        return new Response(
          JSON.stringify({ 
            success: false, 
            error: err instanceof Error ? err.message : 'Erro desconhecido',
            rpc_name: rpcName,
            hint: 'Verifique se a função RPC existe e tem permissões para service_role'
          }),
          { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }
    }

    // ========================================
    // ACTION: DATE_RANGES - Retorna períodos disponíveis para fluxo guiado
    // ========================================
    if (action === 'date_ranges') {
      console.log('[bakery-documents] Calculando períodos de data...');
      
      let query = bakeryClient
        .from('stg_docs_embedded')
        .select('created_at');

      if (projectFilter) {
        query = query.ilike('projeto_guess', `%${projectFilter}%`);
      }
      if (clientFilter) {
        query = query.ilike('cliente_guess', `%${clientFilter}%`);
      }

      const { data: docs, error } = await query;

      if (error) {
        console.error('[bakery-documents] Erro ao calcular períodos:', error);
        throw error;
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

      return new Response(
        JSON.stringify({
          success: true,
          action: 'date_ranges',
          totalDocuments: totalDocs,
          projectFilter,
          clientFilter,
          periods: [
            { label: 'Últimos 30 dias', value: 'last_30', count: periods.last_30 },
            { label: 'Últimos 90 dias', value: 'last_90', count: periods.last_90 },
            { label: 'Últimos 6 meses', value: 'last_180', count: periods.last_180 },
            { label: 'Último ano', value: 'last_365', count: periods.last_365 },
          ],
          years: sortedYears
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // ========================================
    // ACTION: BY_DATE - Busca documentos por período
    // ========================================
    if (action === 'by_date') {
      console.log('[bakery-documents] Buscando documentos por período:', { dateRange, year });
      
      let query = bakeryClient
        .from('stg_docs_embedded')
         .select('item_id, file_name, file_ext, path_full, tipo_documento, cliente_guess, projeto_guess, word_count, created_at')
        .order('created_at', { ascending: false });

      if (projectFilter) {
        query = query.ilike('projeto_guess', `%${projectFilter}%`);
      }
      if (clientFilter) {
        query = query.ilike('cliente_guess', `%${clientFilter}%`);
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
        console.error('[bakery-documents] Erro ao buscar por data:', error);
        throw error;
      }

      // Também contar total
      let countQuery = bakeryClient
        .from('stg_docs_embedded')
        .select('*', { count: 'exact', head: true });

      if (projectFilter) {
        countQuery = countQuery.ilike('projeto_guess', `%${projectFilter}%`);
      }
      if (clientFilter) {
        countQuery = countQuery.ilike('cliente_guess', `%${clientFilter}%`);
      }
      if (dateRange === 'last_30') {
        const cutoff = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
        countQuery = countQuery.gte('created_at', cutoff.toISOString());
      } else if (dateRange === 'last_90') {
        const cutoff = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);
        countQuery = countQuery.gte('created_at', cutoff.toISOString());
      } else if (dateRange === 'last_180') {
        const cutoff = new Date(now.getTime() - 180 * 24 * 60 * 60 * 1000);
        countQuery = countQuery.gte('created_at', cutoff.toISOString());
      } else if (dateRange === 'last_365') {
        const cutoff = new Date(now.getTime() - 365 * 24 * 60 * 60 * 1000);
        countQuery = countQuery.gte('created_at', cutoff.toISOString());
      } else if (dateRange === 'year' && year) {
        const startOfYear = new Date(year, 0, 1);
        const endOfYear = new Date(year, 11, 31, 23, 59, 59);
        countQuery = countQuery.gte('created_at', startOfYear.toISOString()).lte('created_at', endOfYear.toISOString());
      }

      const { count: totalCount } = await countQuery;

      return new Response(
        JSON.stringify({
          success: true,
          action: 'by_date',
          documents: docs || [],
          pagination: {
            page,
            pageSize,
            totalCount: totalCount || docs?.length || 0,
            totalPages: Math.ceil((totalCount || docs?.length || 0) / pageSize),
            hasNext: page < Math.ceil((totalCount || 0) / pageSize),
            hasPrev: page > 1
          },
          filters: {
            projectFilter,
            clientFilter,
            dateRange,
            year,
            dateFilterLabel
          }
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // ========================================
    // ACTION: READ - Ler metadados de um documento específico
    // ========================================
    if (action === 'read') {
      console.log('[bakery-documents] Lendo documento (metadados):', { fileName, itemId, projectFilter });
      
      if (!fileName && !itemId) {
        return new Response(
          JSON.stringify({ success: false, error: 'fileName ou itemId é obrigatório para action: read' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      let query = bakeryClient
        .from('stg_docs_embedded')
        .select('item_id, file_name, file_ext, path_full, tipo_documento, escopo, cliente_guess, projeto_guess, tags, is_template, word_count, created_at');

      if (itemId) {
        query = query.eq('item_id', itemId);
      } else if (fileName) {
        query = query.ilike('file_name', `%${fileName}%`);
        if (projectFilter) {
          query = query.ilike('projeto_guess', `%${projectFilter}%`);
        }
      }

      const { data: docs, error } = await query;

      if (error) {
        console.error('[bakery-documents] Erro ao ler documento:', error);
        throw error;
      }

      if (!docs || docs.length === 0) {
        return new Response(
          JSON.stringify({ 
            success: false, 
            error: `Documento não encontrado: ${fileName || itemId}`,
            documentFound: false
          }),
          { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      const uniqueDocs: Record<string, any> = {};
      
      for (const doc of docs) {
        const id = doc.item_id;
        if (!uniqueDocs[id]) {
          uniqueDocs[id] = {
            item_id: id,
            file_name: doc.file_name,
            file_ext: doc.file_ext,
            path_full: doc.path_full,
            tipo_documento: doc.tipo_documento,
            escopo: doc.escopo,
            cliente_guess: doc.cliente_guess,
            projeto_guess: doc.projeto_guess,
            tags: doc.tags,
            is_template: doc.is_template,
            word_count: doc.word_count,
            created_at: doc.created_at,
            updated_at: null,
            fullContent: null,
            contentNote: 'Use action: read_full for complete content'
          };
        }
      }

      const resultDocs = Object.values(uniqueDocs).slice(0, itemId ? 1 : 5);

      return new Response(
        JSON.stringify({
          success: true,
          action: 'read',
          documents: resultDocs,
          count: resultDocs.length,
          searchCriteria: { fileName, itemId, projectFilter }
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // ========================================
    // ACTION: READ_FULL - Reconstruir conteúdo completo via chunks
    // ========================================
    if (action === 'read_full') {
      console.log('[bakery-documents] Lendo documento completo:', { fileName, itemId, projectFilter });
      
      if (!fileName && !itemId) {
        return new Response(
          JSON.stringify({ success: false, error: 'fileName ou itemId é obrigatório para action: read_full' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      // Passo 1: Buscar metadados do documento
      let docQuery = bakeryClient
        .from('stg_docs_embedded')
        .select('item_id, file_name, file_ext, path_full, tipo_documento, escopo, cliente_guess, projeto_guess, tags, is_template, word_count, created_at');

      if (itemId) {
        docQuery = docQuery.eq('item_id', itemId);
      } else if (fileName) {
        docQuery = docQuery.ilike('file_name', `%${fileName}%`);
        if (projectFilter) {
          docQuery = docQuery.ilike('projeto_guess', `%${projectFilter}%`);
        }
      }

      const { data: docs, error: docError } = await docQuery.limit(1);

      if (docError) {
        console.error('[bakery-documents] Erro ao buscar documento:', docError);
        throw docError;
      }

      if (!docs || docs.length === 0) {
        return new Response(
          JSON.stringify({ 
            success: false, 
            error: `Documento não encontrado: ${fileName || itemId}`,
            documentFound: false
          }),
          { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      const doc = docs[0];
      const targetItemId = doc.item_id;

      // Passo 2: Buscar todos os chunks do documento ordenados por chunk_index
      const { data: chunks, error: chunksError } = await bakeryClient
        .from('stg_chunks_embedded')
        .select('chunk_index, text_chunk, clean_text, content, word_count')
        .eq('item_id', targetItemId)
        .order('chunk_index', { ascending: true });

      if (chunksError) {
        console.error('[bakery-documents] Erro ao buscar chunks:', chunksError);
        // Fallback: retornar apenas metadados
        return new Response(
          JSON.stringify({
            success: true,
            action: 'read_full',
            document: {
              ...doc,
              fullContent: null,
              chunks: [],
              contentNote: 'Chunks not available - check stg_chunks_embedded table'
            }
          }),
          { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      // Passo 3: Reconstruir o conteúdo completo juntando os chunks
      const reconstructedContent = (chunks || [])
        .map(c => c.text_chunk || c.clean_text || c.content || '')
        .join('\n\n');

      const totalChunkWords = (chunks || []).reduce((sum, c) => sum + (c.word_count || 0), 0);

      console.log('[bakery-documents] Documento reconstruído:', {
        file_name: doc.file_name,
        chunksCount: chunks?.length || 0,
        reconstructedLength: reconstructedContent.length,
        totalChunkWords
      });

      return new Response(
        JSON.stringify({
          success: true,
          action: 'read_full',
          document: {
            item_id: doc.item_id,
            file_name: doc.file_name,
            file_ext: doc.file_ext,
            path_full: doc.path_full,
            tipo_documento: doc.tipo_documento,
            escopo: doc.escopo,
            cliente_guess: doc.cliente_guess,
            projeto_guess: doc.projeto_guess,
            tags: doc.tags,
            is_template: doc.is_template,
            word_count: doc.word_count,
            created_at: doc.created_at,
            fullContent: reconstructedContent,
            chunksCount: chunks?.length || 0,
            reconstructedWordCount: totalChunkWords
          }
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // ========================================
    // ACTION: RECENT - Retorna documentos mais recentes
    // ========================================
    if (action === 'recent') {
      console.log('[bakery-documents] Buscando documentos mais recentes...');
      
      let query = bakeryClient
        .from('stg_docs_embedded')
         .select('item_id, file_name, file_ext, path_full, tipo_documento, cliente_guess, projeto_guess, word_count, created_at')
        .order('created_at', { ascending: false });

      if (projectFilter) {
        query = query.ilike('projeto_guess', `%${projectFilter}%`);
      }
      if (clientFilter) {
        query = query.ilike('cliente_guess', `%${clientFilter}%`);
      }

      const { data: docs, error } = await query.limit(limit);

      if (error) {
        console.error('[bakery-documents] Erro ao buscar recentes:', error);
        throw error;
      }

      return new Response(
        JSON.stringify({
          success: true,
          documents: docs || [],
          count: docs?.length || 0,
          action: 'recent',
          projectFilter,
          clientFilter
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // ========================================
    // ACTION: STATS - Estatísticas do projeto
    // ========================================
    if (action === 'stats') {
      console.log('[bakery-documents] Calculando estatísticas...');
      
      let query = bakeryClient
        .from('stg_docs_embedded')
        .select('tipo_documento, word_count, created_at');

      if (projectFilter) {
        query = query.ilike('projeto_guess', `%${projectFilter}%`);
      }
      if (clientFilter) {
        query = query.ilike('cliente_guess', `%${clientFilter}%`);
      }

      const { data: docs, error } = await query;

      if (error) {
        console.error('[bakery-documents] Erro ao calcular stats:', error);
        throw error;
      }

      // Calcular estatísticas
      const totalDocs = docs?.length || 0;
      const totalWords = docs?.reduce((sum, d) => sum + (d.word_count || 0), 0) || 0;
      
      // Agrupar por tipo
      const typeDistribution: Record<string, number> = {};
      docs?.forEach(doc => {
        const tipo = doc.tipo_documento || 'outros';
        typeDistribution[tipo] = (typeDistribution[tipo] || 0) + 1;
      });

      // Documentos mais antigos e mais recentes
      const sortedByDate = [...(docs || [])].sort((a, b) => 
        new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
      );
      
      const oldestDate = sortedByDate[0]?.created_at || null;
      const newestDate = sortedByDate[sortedByDate.length - 1]?.created_at || null;

      return new Response(
        JSON.stringify({
          success: true,
          stats: {
            totalDocuments: totalDocs,
            totalWords,
            typeDistribution,
            oldestDocument: oldestDate,
            newestDocument: newestDate,
            projectFilter,
            clientFilter
          }
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // ========================================
    // ACTION: LIST - Lista paginada de documentos
    // ========================================
    console.log('[bakery-documents] Listando documentos...');
    
    // Primeiro, contar total para paginação
    let countQuery = bakeryClient
      .from('stg_docs_embedded')
      .select('*', { count: 'exact', head: true });

    if (projectFilter) {
      countQuery = countQuery.ilike('projeto_guess', `%${projectFilter}%`);
    }
    if (clientFilter) {
      countQuery = countQuery.ilike('cliente_guess', `%${clientFilter}%`);
    }
    if (typeFilter) {
      countQuery = countQuery.ilike('tipo_documento', `%${typeFilter}%`);
    }

    const { count: totalCount, error: countError } = await countQuery;

    if (countError) {
      console.error('[bakery-documents] Erro ao contar:', countError);
    }

    // Buscar documentos com paginação
    let listQuery = bakeryClient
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
        escopo,
        cliente_guess,
        projeto_guess,
        tags,
        is_template,
        word_count,
         created_at
      `);

    if (projectFilter) {
      listQuery = listQuery.ilike('projeto_guess', `%${projectFilter}%`);
    }
    if (clientFilter) {
      listQuery = listQuery.ilike('cliente_guess', `%${clientFilter}%`);
    }
    if (typeFilter) {
      listQuery = listQuery.ilike('tipo_documento', `%${typeFilter}%`);
    }

    // Ordenação
    const validSortFields = ['created_at', 'file_name', 'word_count', 'tipo_documento'];
    const safeSort = validSortFields.includes(sortBy) ? sortBy : 'created_at';
    listQuery = listQuery.order(safeSort, { ascending: sortOrder === 'asc' });

    // Paginação
    const offset = (page - 1) * pageSize;
    listQuery = listQuery.range(offset, offset + pageSize - 1);

    const { data: documents, error: listError } = await listQuery;

    if (listError) {
      console.error('[bakery-documents] Erro ao listar:', listError);
      throw listError;
    }

    const totalPages = Math.ceil((totalCount || 0) / pageSize);

    console.log('[bakery-documents] Lista gerada:', {
      documentsReturned: documents?.length,
      totalCount,
      page,
      totalPages
    });

    return new Response(
      JSON.stringify({
        success: true,
        documents: documents || [],
        pagination: {
          page,
          pageSize,
          totalCount: totalCount || 0,
          totalPages,
          hasNext: page < totalPages,
          hasPrev: page > 1
        },
        filters: {
          projectFilter,
          clientFilter,
          typeFilter,
          sortBy: safeSort,
          sortOrder
        }
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );

  } catch (error) {
    console.error('[bakery-documents] Erro:', error);
    return new Response(
      JSON.stringify({ 
        success: false, 
        error: error instanceof Error ? error.message : 'Erro interno' 
      }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
