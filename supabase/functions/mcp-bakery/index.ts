/**
 * MCP Server para o banco de dados externo "The Bakery"
 * 
 * Este servidor MCP expõe ferramentas para explorar e consultar
 * as tabelas e views do banco Bakery, permitindo que o agente
 * Lovable entenda melhor a estrutura e os dados.
 * 
 * Usando mcp-lite para compatibilidade com o Lovable Agent.
 */

import { Hono } from "https://deno.land/x/hono@v4.3.11/mod.ts";
import { McpServer, StreamableHttpTransport } from "npm:mcp-lite@^0.10.0";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";

const app = new Hono();

// Inicializar cliente Bakery
function getBakeryClient() {
  const url = Deno.env.get("BAKERY_SUPABASE_URL");
  const key = Deno.env.get("BAKERY_SUPABASE_SERVICE_KEY");
  
  if (!url || !key) {
    throw new Error("BAKERY_SUPABASE_URL or BAKERY_SUPABASE_SERVICE_KEY not configured");
  }
  
  return createClient(url, key);
}

// Criar servidor MCP
const mcpServer = new McpServer({
  name: "bakery-database",
  version: "1.0.0",
});

// ========================================
// TOOL 1: Listar todas as tabelas/views
// ========================================
mcpServer.tool({
  name: "list_tables",
  description: "Lista todas as tabelas e views disponíveis no banco Bakery com contagem de registros",
  inputSchema: {
    type: "object",
    properties: {},
    required: [],
  },
  handler: async () => {
    try {
      const bakery = getBakeryClient();
      
      // Tabelas principais conhecidas
      const tables = [
        { name: "stg_docs_embedded", description: "Documentos com embeddings e metadados completos" },
        { name: "stg_chunks_embedded", description: "Chunks de documentos para busca semântica" },
        { name: "stg_docs_minimalista_embedded", description: "Versão minimalista dos documentos" },
        { name: "vw_project_catalog", description: "VIEW: Catálogo de projetos com contagens agregadas" },
        { name: "vw_project_documents", description: "VIEW: Inventário detalhado de documentos" },
      ];
      
      const results = [];
      
      for (const table of tables) {
        try {
          const { count, error } = await bakery
            .from(table.name)
            .select("*", { count: "exact", head: true });
          
          results.push({
            table: table.name,
            description: table.description,
            count: error ? `Error: ${error.message}` : count,
          });
        } catch (e) {
          results.push({
            table: table.name,
            description: table.description,
            count: `Error: ${e.message}`,
          });
        }
      }
      
      return {
        content: [{
          type: "text",
          text: JSON.stringify(results, null, 2),
        }],
      };
    } catch (error) {
      return {
        content: [{
          type: "text",
          text: `Erro ao listar tabelas: ${error.message}`,
        }],
      };
    }
  },
});

// ========================================
// TOOL 2: Descrever schema de uma tabela
// ========================================
mcpServer.tool({
  name: "describe_table",
  description: "Mostra as colunas e tipos de dados de uma tabela específica, com amostra de dados",
  inputSchema: {
    type: "object",
    properties: {
      table_name: {
        type: "string",
        description: "Nome da tabela (ex: stg_docs_embedded, vw_project_catalog)",
      },
      sample_size: {
        type: "number",
        description: "Quantidade de registros de amostra (default: 3)",
      },
    },
    required: ["table_name"],
  },
  handler: async ({ table_name, sample_size = 3 }) => {
    try {
      const bakery = getBakeryClient();
      
      // Buscar amostra de dados
      const { data, error } = await bakery
        .from(table_name)
        .select("*")
        .limit(sample_size);
      
      if (error) {
        return {
          content: [{
            type: "text",
            text: `Erro ao consultar ${table_name}: ${error.message}`,
          }],
        };
      }
      
      // Extrair schema das colunas
      const columns = data && data.length > 0 
        ? Object.keys(data[0]).map(col => ({
            name: col,
            sample_value: typeof data[0][col] === "object" 
              ? JSON.stringify(data[0][col])?.substring(0, 100) + "..." 
              : String(data[0][col])?.substring(0, 100),
            type: typeof data[0][col],
          }))
        : [];
      
      return {
        content: [{
          type: "text",
          text: JSON.stringify({
            table: table_name,
            columns: columns,
            sample_data: data,
          }, null, 2),
        }],
      };
    } catch (error) {
      return {
        content: [{
          type: "text",
          text: `Erro: ${error.message}`,
        }],
      };
    }
  },
});

// ========================================
// TOOL 3: Consultar dados com filtros
// ========================================
mcpServer.tool({
  name: "query_table",
  description: "Consulta dados de uma tabela com filtros opcionais",
  inputSchema: {
    type: "object",
    properties: {
      table_name: {
        type: "string",
        description: "Nome da tabela a consultar",
      },
      select: {
        type: "string",
        description: "Colunas a selecionar (default: *)",
      },
      filter_column: {
        type: "string",
        description: "Coluna para filtrar (opcional)",
      },
      filter_value: {
        type: "string",
        description: "Valor do filtro (usa ilike com %)",
      },
      limit: {
        type: "number",
        description: "Limite de registros (default: 10)",
      },
      order_by: {
        type: "string",
        description: "Coluna para ordenação",
      },
      ascending: {
        type: "boolean",
        description: "Ordenação ascendente (default: false)",
      },
    },
    required: ["table_name"],
  },
  handler: async ({ 
    table_name, 
    select = "*", 
    filter_column, 
    filter_value, 
    limit = 10,
    order_by,
    ascending = false,
  }) => {
    try {
      const bakery = getBakeryClient();
      
      let query = bakery.from(table_name).select(select);
      
      // Aplicar filtro se especificado
      if (filter_column && filter_value) {
        query = query.ilike(filter_column, `%${filter_value}%`);
      }
      
      // Aplicar ordenação
      if (order_by) {
        query = query.order(order_by, { ascending });
      }
      
      // Aplicar limite
      query = query.limit(limit);
      
      const { data, error, count } = await query;
      
      if (error) {
        return {
          content: [{
            type: "text",
            text: `Erro na consulta: ${error.message}`,
          }],
        };
      }
      
      return {
        content: [{
          type: "text",
          text: JSON.stringify({
            query: {
              table: table_name,
              select,
              filter: filter_column ? `${filter_column} ilike '%${filter_value}%'` : null,
              limit,
            },
            total_returned: data?.length || 0,
            data: data,
          }, null, 2),
        }],
      };
    } catch (error) {
      return {
        content: [{
          type: "text",
          text: `Erro: ${error.message}`,
        }],
      };
    }
  },
});

// ========================================
// TOOL 4: Contagem por cliente/projeto
// ========================================
mcpServer.tool({
  name: "count_by_client",
  description: "Conta documentos agrupados por cliente ou projeto",
  inputSchema: {
    type: "object",
    properties: {
      group_by: {
        type: "string",
        enum: ["client", "project"],
        description: "Agrupar por cliente ou projeto",
      },
      filter_client: {
        type: "string",
        description: "Filtrar por nome de cliente específico (opcional)",
      },
    },
    required: ["group_by"],
  },
  handler: async ({ group_by, filter_client }) => {
    try {
      const bakery = getBakeryClient();
      
      // Usar a view otimizada
      let query = bakery
        .from("vw_project_catalog")
        .select("project, client, doc_count, total_words, last_update");
      
      if (filter_client) {
        query = query.ilike("client", `%${filter_client}%`);
      }
      
      const { data, error } = await query.order("doc_count", { ascending: false });
      
      if (error) {
        return {
          content: [{
            type: "text",
            text: `Erro: ${error.message}`,
          }],
        };
      }
      
      // Agregar por cliente se solicitado
      if (group_by === "client") {
        const clientAgg: Record<string, { doc_count: number; projects: number; total_words: number }> = {};
        
        for (const row of data || []) {
          const client = row.client || "Sem cliente";
          if (!clientAgg[client]) {
            clientAgg[client] = { doc_count: 0, projects: 0, total_words: 0 };
          }
          clientAgg[client].doc_count += row.doc_count || 0;
          clientAgg[client].projects += 1;
          clientAgg[client].total_words += row.total_words || 0;
        }
        
        return {
          content: [{
            type: "text",
            text: JSON.stringify({
              aggregation: "by_client",
              total_clients: Object.keys(clientAgg).length,
              data: Object.entries(clientAgg)
                .sort((a, b) => b[1].doc_count - a[1].doc_count)
                .map(([client, stats]) => ({
                  client,
                  ...stats,
                })),
            }, null, 2),
          }],
        };
      }
      
      // Retornar por projeto
      return {
        content: [{
          type: "text",
          text: JSON.stringify({
            aggregation: "by_project",
            total_projects: data?.length || 0,
            data: data,
          }, null, 2),
        }],
      };
    } catch (error) {
      return {
        content: [{
          type: "text",
          text: `Erro: ${error.message}`,
        }],
      };
    }
  },
});

// ========================================
// TOOL 5: Verificar funções RPC disponíveis
// ========================================
mcpServer.tool({
  name: "list_rpc_functions",
  description: "Lista as funções RPC disponíveis no banco Bakery e testa sua disponibilidade",
  inputSchema: {
    type: "object",
    properties: {},
    required: [],
  },
  handler: async () => {
    try {
      const bakery = getBakeryClient();
      
      const rpcFunctions = [
        { name: "hybrid_search_chunks", description: "Busca híbrida (vetorial + trigram) com RRF" },
        { name: "match_bakery_chunks", description: "Busca vetorial simples por similaridade" },
      ];
      
      const results = [];
      
      for (const fn of rpcFunctions) {
        try {
          // Tentar chamar com parâmetros mínimos para verificar se existe
          const { error } = await bakery.rpc(fn.name, {
            query_embedding: Array(1536).fill(0),
            match_count: 1,
          });
          
          results.push({
            function: fn.name,
            description: fn.description,
            status: error ? `Error: ${error.message}` : "Available",
          });
        } catch (e) {
          results.push({
            function: fn.name,
            description: fn.description,
            status: `Exception: ${e.message}`,
          });
        }
      }
      
      return {
        content: [{
          type: "text",
          text: JSON.stringify(results, null, 2),
        }],
      };
    } catch (error) {
      return {
        content: [{
          type: "text",
          text: `Erro: ${error.message}`,
        }],
      };
    }
  },
});

// ========================================
// TOOL 6: Buscar documento específico
// ========================================
mcpServer.tool({
  name: "find_document",
  description: "Busca um documento específico por nome ou ID",
  inputSchema: {
    type: "object",
    properties: {
      search_term: {
        type: "string",
        description: "Termo de busca (nome do arquivo ou ID)",
      },
      search_in: {
        type: "string",
        enum: ["title", "content", "all"],
        description: "Onde buscar (default: title)",
      },
    },
    required: ["search_term"],
  },
  handler: async ({ search_term, search_in = "title" }) => {
    try {
      const bakery = getBakeryClient();
      
      // Usar vw_project_documents para busca de metadados
      let query = bakery
        .from("vw_project_documents")
        .select("*");
      
      if (search_in === "title" || search_in === "all") {
        query = query.ilike("doc_title", `%${search_term}%`);
      }
      
      const { data, error } = await query.limit(10);
      
      if (error) {
        return {
          content: [{
            type: "text",
            text: `Erro na busca: ${error.message}`,
          }],
        };
      }
      
      return {
        content: [{
          type: "text",
          text: JSON.stringify({
            search_term,
            search_in,
            results_count: data?.length || 0,
            documents: data,
          }, null, 2),
        }],
      };
    } catch (error) {
      return {
        content: [{
          type: "text",
          text: `Erro: ${error.message}`,
        }],
      };
    }
  },
});

// HTTP transport para Edge Functions
const transport = new StreamableHttpTransport();

app.all("/*", async (c) => {
  return await transport.handleRequest(c.req.raw, mcpServer);
});

Deno.serve(app.fetch);
