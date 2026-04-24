/**
 * MCP Server para o banco de dados externo "The Bakery"
 * 
 * Implementação manual do protocolo MCP usando JSON-RPC 2.0
 * para máxima compatibilidade com o Lovable Agent.
 */

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};

// Inicializar cliente Bakery
function getBakeryClient() {
  const url = Deno.env.get("BAKERY_SUPABASE_URL");
  const key = Deno.env.get("BAKERY_SUPABASE_SERVICE_KEY");
  
  if (!url || !key) {
    throw new Error("BAKERY_SUPABASE_URL or BAKERY_SUPABASE_SERVICE_KEY not configured");
  }
  
  return createClient(url, key);
}

// Definição das ferramentas MCP
const tools = [
  {
    name: "list_tables",
    description: "Lista todas as tabelas e views disponíveis no banco Bakery com contagem de registros",
    inputSchema: {
      type: "object",
      properties: {},
      required: [],
    },
  },
  {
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
  },
  {
    name: "query_table",
    description: "Consulta dados de uma tabela com filtros opcionais",
    inputSchema: {
      type: "object",
      properties: {
        table_name: { type: "string", description: "Nome da tabela a consultar" },
        select: { type: "string", description: "Colunas a selecionar (default: *)" },
        filter_column: { type: "string", description: "Coluna para filtrar (opcional)" },
        filter_value: { type: "string", description: "Valor do filtro (usa ilike com %)" },
        limit: { type: "number", description: "Limite de registros (default: 10)" },
      },
      required: ["table_name"],
    },
  },
  {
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
  },
  {
    name: "find_document",
    description: "Busca um documento específico por nome ou ID",
    inputSchema: {
      type: "object",
      properties: {
        search_term: { type: "string", description: "Termo de busca (nome do arquivo ou ID)" },
        search_in: { type: "string", enum: ["title", "content", "all"], description: "Onde buscar (default: title)" },
      },
      required: ["search_term"],
    },
  },
];

// Handlers para cada ferramenta
async function handleListTables() {
  const bakery = getBakeryClient();
  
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
        count: `Error: ${(e as Error)?.message}`,
      });
    }
  }
  
  return results;
}

async function handleDescribeTable(args: { table_name: string; sample_size?: number }) {
  const bakery = getBakeryClient();
  const { table_name, sample_size = 3 } = args;
  
  const { data, error } = await bakery
    .from(table_name)
    .select("*")
    .limit(sample_size);
  
  if (error) {
    throw new Error(`Erro ao consultar ${table_name}: ${error.message}`);
  }
  
  const columns = data && data.length > 0 
    ? Object.keys(data[0]).map(col => ({
        name: col,
        sample_value: typeof data[0][col] === "object" 
          ? JSON.stringify(data[0][col])?.substring(0, 100) + "..." 
          : String(data[0][col])?.substring(0, 100),
        type: typeof data[0][col],
      }))
    : [];
  
  return { table: table_name, columns, sample_data: data };
}

async function handleQueryTable(args: {
  table_name: string;
  select?: string;
  filter_column?: string;
  filter_value?: string;
  limit?: number;
}) {
  const bakery = getBakeryClient();
  const { table_name, select = "*", filter_column, filter_value, limit = 10 } = args;
  
  let query = bakery.from(table_name).select(select);
  
  if (filter_column && filter_value) {
    query = query.ilike(filter_column, `%${filter_value}%`);
  }
  
  const { data, error } = await query.limit(limit);
  
  if (error) {
    throw new Error(`Erro na consulta: ${error.message}`);
  }
  
  return {
    query: { table: table_name, select, filter: filter_column ? `${filter_column} ilike '%${filter_value}%'` : null, limit },
    total_returned: data?.length || 0,
    data,
  };
}

async function handleCountByClient(args: { group_by: string; filter_client?: string }) {
  const bakery = getBakeryClient();
  const { group_by, filter_client } = args;
  
  let query = bakery
    .from("vw_project_catalog")
    .select("project, client, doc_count, total_words, last_update");
  
  if (filter_client) {
    query = query.ilike("client", `%${filter_client}%`);
  }
  
  const { data, error } = await query.order("doc_count", { ascending: false });
  
  if (error) {
    throw new Error(`Erro: ${error.message}`);
  }
  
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
      aggregation: "by_client",
      total_clients: Object.keys(clientAgg).length,
      data: Object.entries(clientAgg)
        .sort((a, b) => b[1].doc_count - a[1].doc_count)
        .map(([client, stats]) => ({ client, ...stats })),
    };
  }
  
  return {
    aggregation: "by_project",
    total_projects: data?.length || 0,
    data,
  };
}

async function handleFindDocument(args: { search_term: string; search_in?: string }) {
  const bakery = getBakeryClient();
  const { search_term, search_in = "title" } = args;
  
  let query = bakery.from("vw_project_documents").select("*");
  
  if (search_in === "title" || search_in === "all") {
    query = query.ilike("doc_title", `%${search_term}%`);
  }
  
  const { data, error } = await query.limit(10);
  
  if (error) {
    throw new Error(`Erro na busca: ${error.message}`);
  }
  
  return {
    search_term,
    search_in,
    results_count: data?.length || 0,
    documents: data,
  };
}

// Executor de ferramentas
async function executeTool(name: string, args: Record<string, unknown>) {
  switch (name) {
    case "list_tables":
      return await handleListTables();
    case "describe_table":
      return await handleDescribeTable(args as { table_name: string; sample_size?: number });
    case "query_table":
      return await handleQueryTable(args as { table_name: string; select?: string; filter_column?: string; filter_value?: string; limit?: number });
    case "count_by_client":
      return await handleCountByClient(args as { group_by: string; filter_client?: string });
    case "find_document":
      return await handleFindDocument(args as { search_term: string; search_in?: string });
    default:
      throw new Error(`Tool not found: ${name}`);
  }
}

// Handler principal do protocolo MCP (JSON-RPC 2.0)
async function handleMCPRequest(request: Request): Promise<Response> {
  const body = await request.json();
  console.log("MCP Request:", JSON.stringify(body));
  
  const { method, params, id } = body;
  
  try {
    let result;
    
    switch (method) {
      case "initialize":
        // Aceitar a versão do cliente para compatibilidade
        const clientVersion = params?.protocolVersion || "2024-11-05";
        result = {
          protocolVersion: clientVersion,
          capabilities: { 
            tools: { listChanged: true },
            resources: {},
            prompts: {},
          },
          serverInfo: { name: "bakery-database", version: "1.0.0" },
        };
        break;
        
      case "tools/list":
        result = { tools };
        break;
        
      case "tools/call":
        const { name, arguments: toolArgs } = params;
        const toolResult = await executeTool(name, toolArgs || {});
        result = {
          content: [{ type: "text", text: JSON.stringify(toolResult, null, 2) }],
        };
        break;
        
      case "notifications/initialized":
        // Client acknowledged initialization
        return new Response(null, { status: 204, headers: corsHeaders });
        
      default:
        throw new Error(`Unknown method: ${method}`);
    }
    
    return new Response(
      JSON.stringify({ jsonrpc: "2.0", id, result }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (error) {
    console.error("MCP Error:", error);
    return new Response(
      JSON.stringify({
        jsonrpc: "2.0",
        id,
        error: { code: -32000, message: (error as Error)?.message },
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 200 }
    );
  }
}

Deno.serve(async (req) => {
  // CORS preflight
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  
  // Handle GET request for SSE/connection check
  if (req.method === "GET") {
    return new Response(
      JSON.stringify({ status: "ok", server: "bakery-database", version: "1.0.0" }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
  
  // Handle POST requests (JSON-RPC)
  if (req.method === "POST") {
    return await handleMCPRequest(req);
  }
  
  return new Response("Method not allowed", { status: 405, headers: corsHeaders });
});
