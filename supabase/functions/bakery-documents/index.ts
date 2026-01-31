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
  action: 'list' | 'recent' | 'stats';
  projectFilter?: string | null;
  clientFilter?: string | null;
  typeFilter?: string | null;
  sortBy?: 'created_at' | 'file_name' | 'word_count' | 'tipo_documento';
  sortOrder?: 'asc' | 'desc';
  page?: number;
  pageSize?: number;
  limit?: number;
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
      limit = 10
    } = params;

    console.log('[bakery-documents] Request:', { action, projectFilter, clientFilter, typeFilter, sortBy, sortOrder, page, pageSize });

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
    // ACTION: RECENT - Retorna documentos mais recentes
    // ========================================
    if (action === 'recent') {
      console.log('[bakery-documents] Buscando documentos mais recentes...');
      
      let query = bakeryClient
        .from('stg_docs_embedded')
        .select('item_id, file_name, file_ext, path_full, tipo_documento, cliente_guess, projeto_guess, word_count, created_at, updated_at')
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
        created_at,
        updated_at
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
