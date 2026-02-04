import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.56.0';

/**
 * bakery-catalog - Edge Function para listar projetos e clientes da base de conhecimento The Bakery
 * 
 * OBJETIVO:
 * Fornecer um "mapa" da base de conhecimento para:
 * - Mostrar sidebar com projetos no frontend
 * - Permitir filtros por projeto/cliente
 * - Responder perguntas de contagem rapidamente
 * 
 * Estrutura do banco externo (projeto iihemzdmqzerxrpgasdj):
 * - stg_docs_embedded: Documentos completos com metadados (cliente, projeto, tipo)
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

interface ProjectCatalogEntry {
  name: string;
  client: string;
  documentCount: number;
  wordCount: number;
  documentTypes: string[];
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const body = await req.json().catch(() => ({}));
    const action = body.action || 'catalog';
    const limit = body.limit || 100;
    
    console.log('[bakery-catalog] Action:', action, 'Limit:', limit);

    // Validar variáveis de ambiente
    const bakeryUrl = Deno.env.get('BAKERY_SUPABASE_URL');
    const bakeryKey = Deno.env.get('BAKERY_SUPABASE_SERVICE_KEY');

    if (!bakeryUrl || !bakeryKey) {
      console.error('[bakery-catalog] Credenciais do Bakery não configuradas');
      return new Response(
        JSON.stringify({ success: false, error: 'Configuração do Bakery incompleta' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Conectar ao Supabase do Bakery
    const bakeryClient = createClient(bakeryUrl, bakeryKey);

    // ========================================
    // ACTION: list_projects - Otimizado via vw_project_catalog
    // ========================================
    if (action === 'list_projects') {
      console.log('[bakery-catalog] Usando vw_project_catalog para listagem rápida');
      
      const { data, error } = await bakeryClient
        .from('vw_project_catalog')
        .select('project, client, doc_count, total_words')
        .order('doc_count', { ascending: false })
        .limit(limit);
      
      if (error) {
        console.log('[bakery-catalog] vw_project_catalog error, usando fallback:', error.message);
        // Fallback to direct query
        return await fallbackProjectList(bakeryClient, limit, corsHeaders);
      }
      
      console.log('[bakery-catalog] Retornando', data?.length, 'projetos via view');
      
      return new Response(
        JSON.stringify({ 
          success: true,
          projects: data || [] 
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }
    
    // ========================================
    // ACTION: list_clients - Lista clientes únicos
    // ========================================
    if (action === 'list_clients') {
      const { data, error } = await bakeryClient
        .from('vw_project_catalog')
        .select('client, doc_count')
        .not('client', 'is', null)
        .order('doc_count', { ascending: false })
        .limit(limit);
      
      if (error) {
        return new Response(
          JSON.stringify({ success: false, error: error.message }),
          { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }
      
      // Aggregate by client
      const clientMap = new Map<string, number>();
      for (const row of data || []) {
        if (row.client) {
          const existing = clientMap.get(row.client) || 0;
          clientMap.set(row.client, existing + (row.doc_count || 0));
        }
      }
      
      const clients = Array.from(clientMap.entries())
        .map(([name, count]) => ({ name, doc_count: count }))
        .sort((a, b) => b.doc_count - a.doc_count);
      
      return new Response(
        JSON.stringify({ success: true, clients }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // ========================================
    // ACTION: list_project_documents - Lista documentos de um projeto específico
    // Utiliza paginação para buscar TODOS os documentos (sem limite de 1000 rows)
    // ========================================
    if (action === 'list_project_documents') {
      const projectFilter = body.project;
      
      if (!projectFilter) {
        return new Response(
          JSON.stringify({ success: false, error: 'Parâmetro "project" é obrigatório' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }
      
      console.log('[bakery-catalog] Listando documentos do projeto:', projectFilter);
      
      // Busca paginada para superar limite de 1000 rows do Supabase
      const allDocuments: any[] = [];
      const pageSize = 1000;
      let offset = 0;
      const maxDocs = limit || 5000; // Safety limit
      
      while (allDocuments.length < maxDocs) {
        // Tenta usar a view otimizada primeiro
        const { data, error } = await bakeryClient
          .from('vw_project_documents')
          .select('item_id, file_name, tipo_documento, cliente, projeto, word_count, data_formatada')
          .or(`projeto.ilike.%${projectFilter}%,cliente.ilike.%${projectFilter}%`)
          .order('file_name', { ascending: true })
          .range(offset, offset + pageSize - 1);
        
        if (error) {
          console.log('[bakery-catalog] vw_project_documents error, usando fallback:', error.message);
          
          // Fallback para stg_docs_embedded com paginação
          const fallbackDocs: any[] = [];
          let fallbackOffset = 0;
          
          while (fallbackDocs.length < maxDocs) {
            const { data: fallbackData, error: fallbackError } = await bakeryClient
              .from('stg_docs_embedded')
              .select('item_id, file_name, tipo_documento, cliente_guess, projeto_guess, word_count, created_at')
              .or(`projeto_guess.ilike.%${projectFilter}%,cliente_guess.ilike.%${projectFilter}%`)
              .order('file_name', { ascending: true })
              .range(fallbackOffset, fallbackOffset + pageSize - 1);
            
            if (fallbackError) {
              return new Response(
                JSON.stringify({ success: false, error: fallbackError.message }),
                { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
              );
            }
            
            if (!fallbackData || fallbackData.length === 0) break;
            fallbackDocs.push(...fallbackData);
            if (fallbackData.length < pageSize) break;
            fallbackOffset += pageSize;
          }
          
          const documents = fallbackDocs.map(doc => ({
            item_id: doc.item_id,
            file_name: doc.file_name,
            tipo_documento: doc.tipo_documento,
            cliente: doc.cliente_guess,
            projeto: doc.projeto_guess,
            word_count: doc.word_count,
            data_formatada: doc.created_at ? new Date(doc.created_at).toLocaleDateString('pt-BR') : null,
          }));
          
          console.log('[bakery-catalog] Retornando', documents.length, 'documentos via fallback');
          
          return new Response(
            JSON.stringify({ success: true, documents, total: documents.length }),
            { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          );
        }
        
        if (!data || data.length === 0) break;
        allDocuments.push(...data);
        console.log('[bakery-catalog] Batch:', data.length, 'Total:', allDocuments.length);
        if (data.length < pageSize) break;
        offset += pageSize;
      }
      
      console.log('[bakery-catalog] Retornando', allDocuments.length, 'documentos do projeto');
      
      return new Response(
        JSON.stringify({ success: true, documents: allDocuments, total: allDocuments.length }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // ========================================
    // DEFAULT ACTION: catalog - Full catalog with stats
    // ========================================
    console.log('[bakery-catalog] Executando query paginada em stg_docs_embedded...');
    
    // Paginação para evitar limite de 1000 rows do Supabase
    const allDocs: any[] = [];
    const pageSize = 1000;
    let offset = 0;
    
    while (true) {
      const { data: batch, error: batchError } = await bakeryClient
        .from('stg_docs_embedded')
        .select('projeto_guess, cliente_guess, tipo_documento, word_count')
        .range(offset, offset + pageSize - 1);
      
      if (batchError) {
        console.error('[bakery-catalog] Erro na paginação offset', offset, ':', batchError);
        break;
      }
      
      if (!batch || batch.length === 0) break;
      allDocs.push(...batch);
      console.log('[bakery-catalog] Batch:', batch.length, 'Total:', allDocs.length);
      
      if (batch.length < pageSize) break;
      offset += pageSize;
      if (offset >= 20000) break; // Safety limit
    }
    
    console.log('[bakery-catalog] Total docs para agregação:', allDocs.length);

    // Agrupar por cliente/projeto
    const projectMap: Record<string, {
      client: string;
      documentCount: number;
      wordCount: number;
      documentTypes: Set<string>;
    }> = {};

    for (const doc of allDocs) {
      const client = (doc.cliente_guess || '').trim();
      const project = (doc.projeto_guess || '').trim();
      const key = client || project || 'Sem Classificação';
      
      if (!projectMap[key]) {
        projectMap[key] = {
          client: client || project || 'Desconhecido',
          documentCount: 0,
          wordCount: 0,
          documentTypes: new Set()
        };
      }

      projectMap[key].documentCount++;
      projectMap[key].wordCount += doc.word_count || 0;
      
      if (doc.tipo_documento) {
        projectMap[key].documentTypes.add(doc.tipo_documento);
      }
    }

    // Converter para array e ordenar por quantidade de documentos
    const projects = Object.entries(projectMap)
      .map(([name, data]) => ({
        name,
        client: data.client,
        documentCount: data.documentCount,
        wordCount: data.wordCount,
        documentTypes: Array.from(data.documentTypes)
      }))
      .sort((a, b) => b.documentCount - a.documentCount);

    // Calcular estatísticas gerais
    const { count: totalDocuments } = await bakeryClient
      .from('stg_docs_embedded')
      .select('*', { count: 'exact', head: true });

    const { count: totalChunks } = await bakeryClient
      .from('stg_chunks_embedded')
      .select('*', { count: 'exact', head: true });

    // Clientes únicos
    const uniqueClients = [...new Set(projects.map(p => p.client).filter(Boolean))];

    console.log('[bakery-catalog] Catálogo gerado:', {
      totalProjects: projects.length,
      totalClients: uniqueClients.length,
      totalDocuments: allDocs.length,
      totalChunks
    });

    return new Response(
      JSON.stringify({
        success: true,
        projects,
        stats: {
          totalProjects: projects.length,
          totalClients: uniqueClients.length,
          totalDocuments: allDocs.length,
          totalChunks: totalChunks || 0,
          uniqueClients
        },
        source: 'direct_paginated_query',
        lastUpdated: new Date().toISOString()
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );

  } catch (error) {
    console.error('[bakery-catalog] Erro:', error);
    return new Response(
      JSON.stringify({ 
        success: false, 
        error: error instanceof Error ? error.message : 'Erro interno' 
      }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});

// Fallback function when vw_project_catalog is not available
async function fallbackProjectList(bakeryClient: any, limit: number, corsHeaders: Record<string, string>) {
  console.log('[bakery-catalog] Fallback: agregando de stg_docs_embedded');
  
  const allDocs: any[] = [];
  const pageSize = 1000;
  let offset = 0;
  
  while (offset < 10000) {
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
      project: key === '__unclassified__' ? 'Sem Classificação' : key, 
      client: doc.cliente_guess || '', 
      doc_count: 0 
    };
    existing.doc_count++;
    projectMap.set(key, existing);
  }
  
  const projects = Array.from(projectMap.values())
    .sort((a, b) => b.doc_count - a.doc_count)
    .slice(0, limit);
  
  return new Response(
    JSON.stringify({ success: true, projects }),
    { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
  );
}
