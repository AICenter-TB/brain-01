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
    // PASSO 1: Tentar usar view materializada (se existir)
    // ========================================
    let projects: ProjectCatalogEntry[] = [];
    let usedMaterializedView = false;

    try {
      const { data: viewData, error: viewError } = await bakeryClient
        .from('vw_project_catalog')
        .select('*')
        .order('document_count', { ascending: false });

      if (!viewError && viewData && viewData.length > 0) {
        console.log('[bakery-catalog] Usando view materializada vw_project_catalog');
        usedMaterializedView = true;
        
        projects = viewData.map((row: any) => ({
          name: row.project_name || 'Unknown',
          client: row.client_name || 'Unknown',
          documentCount: row.document_count || 0,
          wordCount: row.total_words || 0,
          documentTypes: row.document_types || []
        }));
      }
    } catch (e) {
      console.log('[bakery-catalog] View materializada não disponível, usando query direta');
    }

    // ========================================
    // PASSO 2: Fallback - Query direta em stg_docs_embedded
    // ========================================
    if (projects.length === 0) {
      console.log('[bakery-catalog] Executando query direta em stg_docs_embedded...');

      // Buscar todos os documentos com projeto_guess preenchido
      const { data: docsData, error: docsError } = await bakeryClient
        .from('stg_docs_embedded')
        .select('projeto_guess, cliente_guess, tipo_documento, word_count')
        .not('projeto_guess', 'is', null)
        .not('projeto_guess', 'eq', '');

      if (docsError) {
        console.error('[bakery-catalog] Erro ao buscar documentos:', docsError);
        throw new Error('Erro ao buscar documentos');
      }

      // Agrupar por projeto manualmente
      const projectMap: Record<string, {
        client: string;
        documentCount: number;
        wordCount: number;
        documentTypes: Set<string>;
      }> = {};

      (docsData || []).forEach((doc: any) => {
        const projectName = doc.projeto_guess?.trim() || 'Unknown';
        
        if (!projectMap[projectName]) {
          projectMap[projectName] = {
            client: doc.cliente_guess || 'Unknown',
            documentCount: 0,
            wordCount: 0,
            documentTypes: new Set()
          };
        }

        projectMap[projectName].documentCount++;
        projectMap[projectName].wordCount += doc.word_count || 0;
        
        if (doc.tipo_documento) {
          projectMap[projectName].documentTypes.add(doc.tipo_documento);
        }
      });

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
    }

    // ========================================
    // PASSO 3: Calcular estatísticas gerais
    // ========================================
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
      totalDocuments,
      totalChunks,
      usedMaterializedView
    });

    return new Response(
      JSON.stringify({
        success: true,
        projects,
        stats: {
          totalProjects: projects.length,
          totalClients: uniqueClients.length,
          totalDocuments: totalDocuments || 0,
          totalChunks: totalChunks || 0,
          uniqueClients
        },
        source: usedMaterializedView ? 'materialized_view' : 'direct_query',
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
