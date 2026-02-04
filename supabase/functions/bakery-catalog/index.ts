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
    console.log('[bakery-catalog] Iniciando listagem de projetos...');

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
    // Usar stg_docs_minimalista_embedded (tabela leve, sem embeddings)
    // ========================================
    let projects: ProjectCatalogEntry[] = [];

    console.log('[bakery-catalog] Executando query paginada em stg_docs_minimalista_embedded...');
    
    // Paginação para evitar limite de 1000 rows do Supabase
    const allDocs: any[] = [];
    const pageSize = 1000;
    let offset = 0;
    
    while (true) {
      const { data: batch, error: batchError } = await bakeryClient
        .from('stg_docs_minimalista_embedded')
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
    projects = Object.entries(projectMap)
      .map(([name, data]) => ({
        name,
        client: data.client,
        documentCount: data.documentCount,
        wordCount: data.wordCount,
        documentTypes: Array.from(data.documentTypes)
      }))
      .sort((a, b) => b.documentCount - a.documentCount);

    // ========================================
    // PASSO 3: Calcular estatísticas gerais
    // ========================================
    const { count: totalDocuments } = await bakeryClient
      .from('stg_docs_minimalista_embedded')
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
