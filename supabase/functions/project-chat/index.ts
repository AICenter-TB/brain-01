/**
 * PROJECT-CHAT - Edge Function para chat com assistente de projetos
 * 
 * Usa Lovable AI Gateway (openai/gpt-5.2) por padrão.
 * Auto-detecta quando busca web é necessária e usa OpenAI gpt-5-search-api.
 * Aceita chamadas via baseHandler (action: 'enviar')
 */

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.56.0';
import { 
  getAllSecurityHeaders, 
  createOptionsResponse, 
  createErrorResponse,
  createSuccessResponse,
  secureLog 
} from '../_shared/security.ts';
import {
  createEntityHandler,
  type RequestContext,
} from '../_shared/baseHandler.ts';

const LOVABLE_AI_URL = 'https://ai.gateway.lovable.dev/v1/chat/completions';
const DEFAULT_MODEL = 'openai/gpt-5.2';

/**
 * Classifica automaticamente se a mensagem do usuário precisa de busca web.
 */
async function needsWebSearch(messages: any[]): Promise<boolean> {
  const lastUserMsg = [...messages].reverse().find((m: any) => m.role === 'user');
  if (!lastUserMsg) return false;
  const text = String(lastUserMsg.content || '').toLowerCase();

  const hasPerplexity = !!Deno.env.get("PERPLEXITY_API_KEY");
  if (!hasPerplexity) return false;

  // Quick keyword-based detection
  const webKeywords = [
    // Temporal / real-time (PT)
    'hoje', 'agora', 'atual', 'atualmente', 'neste momento', 'recente', 'recentemente',
    'última hora', 'ultimamente', 'nesta semana', 'este mês', 'este ano',
    // Temporal / real-time (EN)
    'today', 'current', 'currently', 'latest', 'right now', 'recently', 'this week',
    'this month', 'this year', 'breaking', 'just now', 'live', 'up to date', 'up-to-date',
    // Finance (PT)
    'cotação', 'dólar', 'euro', 'câmbio', 'bitcoin', 'cripto', 'ação', 'ações',
    'bolsa', 'ibovespa',
    // Finance (EN)
    'nasdaq', 'price', 'stock', 'market', 'exchange rate', 'crypto', 'cryptocurrency',
    'dow jones', 's&p 500', 'trading', 'forex', 'commodity', 'commodities',
    // News / events (PT)
    'notícia', 'notícias', 'aconteceu', 'acontecendo', 'confirmado', 'confirmada',
    'marcado', 'marcada', 'reunião', 'encontro', 'evento', 'eleição', 'eleições',
    'o que aconteceu',
    // News / events (EN)
    'news', 'what happened', 'score', 'result', 'election', 'elections', 'meeting',
    'event', 'conference', 'summit', 'announcement', 'announced', 'confirmed',
    'scheduled', 'headlines', 'trending', 'viral',
    // Explicit search intent (PT)
    'pesquise', 'pesquisar', 'pesquisa', 'busque', 'buscar', 'busca',
    'procure', 'procurar', 'ache', 'achar', 'encontre', 'encontrar',
    'verifique', 'verificar', 'cheque', 'checar', 'confira', 'conferir',
    'consulte', 'consultar', 'descubra', 'descobrir', 'investigue', 'investigar',
    'na internet', 'na web', 'no google', 'online',
    'veja na internet', 'buscar na internet', 'rode a internet',
    'me traga', 'me mostre', 'me diga', 'me informe',
    // Explicit search intent (EN)
    'search', 'search for', 'look up', 'look it up', 'find online', 'find out',
    'google it', 'google this', 'browse', 'browse the web', 'browse the internet',
    'check online', 'search the web', 'search the internet', 'search online',
    'run a search', 'do a search', 'look online', 'look on the internet',
    'look on the web', 'fetch', 'fetch me', 'pull up', 'bring me', 'show me',
    'tell me', 'give me', 'get me', 'can you find', 'can you search',
    'can you look up', 'check the internet', 'check the web', 'go online',
    'investigate', 'research', 'dig up', 'look into',
    // Questions about real-world facts (PT)
    'quanto está', 'quanto custa', 'qual o valor', 'qual o preço',
    'quem ganhou', 'quem venceu',
    // Questions about real-world facts (EN)
    'who won', 'how much', 'how much is', 'how much does', 'what is the price',
    'what is the value', 'what is the cost', 'how many', 'when is', 'when was',
    'where is', 'who is', 'what time', 'is it true', 'did it happen',
    // Weather / climate (PT)
    'preço', 'tempo agora', 'clima hoje', 'previsão',
    // Weather / climate (EN)
    'weather', 'forecast', 'temperature', 'rain', 'storm', 'hurricane', 'climate',
  ];
  
  if (webKeywords.some(kw => text.includes(kw))) {
    secureLog('Web search detected via keywords', { query: text.substring(0, 80) });
    return true;
  }

  // AI-based classification for ambiguous queries
  const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
  if (!LOVABLE_API_KEY) return false;

  try {
    const response = await fetch(LOVABLE_AI_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: 'google/gemini-2.5-flash-lite',
        messages: [
          {
            role: "system",
            content: `Classify if this message needs a real-time web search. Reply ONLY with the word YES or NO. Nothing else.

YES = needs current/live data (prices, news, events, weather, sports, recent announcements)
NO = general knowledge, creative tasks, code, historical facts, conversation`
          },
          { role: "user", content: lastUserMsg.content }
        ],
        max_tokens: 5,
        temperature: 0,
      }),
    });

    if (!response.ok) return false;
    const data = await response.json();
    const answer = (data.choices?.[0]?.message?.content || '').trim().toUpperCase();
    secureLog('Auto web search classification', { answer, query: text.substring(0, 80) });
    return answer.includes('YES');
  } catch (err) {
    secureLog('Web search classification error', { error: err instanceof Error ? err.message : 'unknown' });
    return false;
  }
}

/**
 * Handler para envio de mensagem no chat
 */
async function handleEnviar(context: RequestContext): Promise<Response> {
  const { body } = context;
  const { messages, projectData, documentContext, images } = body;

  // If images are attached, transform last user message into multimodal content
  let processedMessages = messages;
  if (Array.isArray(images) && images.length > 0 && Array.isArray(messages) && messages.length > 0) {
    const last = messages[messages.length - 1];
    if (last?.role === 'user') {
      const imgParts = images
        .filter((u: any) => typeof u === 'string' && u.startsWith('data:image'))
        .slice(0, 4)
        .map((url: string) => ({ type: 'image_url', image_url: { url } }));
      const textPart = { type: 'text', text: String(last.content || 'Analyze the attached image(s).') };
      processedMessages = [
        ...messages.slice(0, -1),
        { role: 'user', content: [textPart, ...imgParts] },
      ];
    }
  }

  const shouldSearch = await needsWebSearch(messages);

  if (shouldSearch && (!images || images.length === 0)) {
    secureLog('Auto-routing to web search (OpenAI)');
    return await processWebSearch(messages, projectData);
  }
  return await processChat(processedMessages, projectData, documentContext);
}

/**
 * Busca o prompt customizado da tabela system_settings
 */
async function getCustomSystemPrompt(): Promise<string> {
  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const sb = createClient(supabaseUrl, supabaseKey);
    const { data } = await sb
      .from('system_settings')
      .select('value')
      .eq('key', 'chat_system_prompt')
      .single();
    return data?.value || '';
  } catch {
    return '';
  }
}

/**
 * Constrói o contexto estruturado do projeto para o LLM
 */
function buildProjectContext(projectData: any): string {
  if (!projectData) return 'No project data available.';

  const enrichedSummary = projectData._enriched_summary || {};

  let context = `You are a project management assistant helping users analyze project details.
You respond in Portuguese (pt-BR) by default, but match the user's language if they write in English.
Be concise, professional, and data-driven. Use the structured data below to answer questions.

IMPORTANT BEHAVIOR RULES:
- ALWAYS answer the user's question directly and fully. Do NOT refuse to provide factual or publicly available information.
- Never respond with excessive disclaimers or refusals. Be helpful and direct.

FORMATTING RULES (MANDATORY):
- Always use **bold** (double asterisks) for important terms, names, numbers, percentages, statuses and key concepts.
- Use bullet points (- or •) for lists.
- Use numbered lists (1. 2. 3.) for sequential steps.
- Use ### headers for sections when the response is long.
- Keep paragraphs short (2-3 sentences max).

INTERACTIVE CHARTS (USE WHEN ASKED FOR CHARTS, GRAPHS, BURNDOWN, PROGRESS VISUALIZATION):
When the user asks to "show a chart", "show a graph", "burndown chart", "progress chart", or any visual/data representation, output a chart block using this exact format:

\`\`\`chart
{"type":"bar","title":"Chart Title","data":[{"name":"Label1","value":10},{"name":"Label2","value":20}],"xKey":"name","yKeys":["value"]}
\`\`\`

Supported chart types: "bar", "line", "pie".
- For bar/line charts: provide "xKey" (category axis) and "yKeys" (numeric columns).
- For pie charts: provide "xKey" (label) and one entry in "yKeys" (value).
- Use real project data from the context below to populate chart data.
- You can include multiple chart blocks in a single response.
- Always add a brief text explanation before or after the chart.

IMAGES:
- If you reference an image URL, place it on its own line so it renders inline: https://example.com/image.png
- You can also use markdown image syntax: ![description](url)

LINKS:
- When referencing external resources, place URLs on their own line for rich preview cards.
- You can also use markdown links: [text](url)

═══════════════════════════════════
PROJECT INFORMATION
═══════════════════════════════════
- Name: ${projectData.nome || 'N/A'}
- Client: ${projectData.cliente || 'N/A'}
- Type: ${projectData.tipo_projeto || 'N/A'}
- Status: ${projectData.status || 'N/A'}
- Progress: ${projectData.progress_percentage ?? 'N/A'}%
- Description: ${projectData.descricao || 'N/A'}
- Created: ${projectData.created_at || 'N/A'}
`;

  // ─── Summary Stats ───
  if (enrichedSummary.total_deliverables || enrichedSummary.total_tasks) {
    context += `
═══════════════════════════════════
QUICK STATS
═══════════════════════════════════
- Total Deliverables: ${enrichedSummary.total_deliverables || 0}
- Total Tasks: ${enrichedSummary.total_tasks || 0}
- Completed Tasks: ${enrichedSummary.completed_tasks || 0}
- Team Members: ${enrichedSummary.team_count || 0}
`;
  }

  // ─── Stages ───
  if (projectData.project_stages?.length > 0) {
    context += `
═══════════════════════════════════
STAGES (${projectData.project_stages.length})
═══════════════════════════════════
`;
    projectData.project_stages.forEach((stage: any, i: number) => {
      context += `${i + 1}. ${stage.nome} [${stage.status || 'pending'}]
   - Description: ${stage.descricao || 'N/A'}
   - Start: ${stage.inicio || 'N/A'} | End: ${stage.fim_previsto || 'N/A'}
   - Responsible: ${stage.responsavel_email || 'N/A'}
   ${stage.completed_at ? `- Completed: ${stage.completed_at}` : ''}
`;
    });
  }

  // ─── Deliverables + Tasks ───
  if (projectData.project_deliverables?.length > 0) {
    context += `
═══════════════════════════════════
DELIVERABLES & TASKS
═══════════════════════════════════
`;
    projectData.project_deliverables.forEach((d: any, i: number) => {
      const tasks = d.project_tasks || [];
      const completedTasks = tasks.filter((t: any) => t.status === 'completed').length;
      context += `
📦 ${i + 1}. ${d.name} [${d.status || 'pending'}] — ${d.completion_percentage ?? 0}% complete
   - Tasks: ${completedTasks}/${tasks.length} completed
   ${d.due_date ? `- Due: ${d.due_date}` : ''}
`;
      if (tasks.length > 0) {
        tasks.forEach((t: any) => {
          context += `     • ${t.name} [${t.status || 'pending'}]${t.assignee_id ? ` → assigned` : ''}${t.start_date ? ` | ${t.start_date}` : ''}${t.end_date ? ` → ${t.end_date}` : ''}
`;
        });
      }
    });
  }

  // ─── Team Members ───
  const teamMembers = projectData.project_team_members || projectData.team_members || [];
  if (teamMembers.length > 0) {
    context += `
═══════════════════════════════════
TEAM MEMBERS (${teamMembers.length})
═══════════════════════════════════
`;
    teamMembers.forEach((member: any) => {
      context += `- ${member.nome} (${member.cargo || 'N/A'}) — Role: ${member.papel || 'Member'}
`;
    });
  }

  // ─── Objectives ───
  if (projectData.project_objectives?.length > 0) {
    context += `
═══════════════════════════════════
OBJECTIVES
═══════════════════════════════════
`;
    projectData.project_objectives.forEach((obj: any, i: number) => {
      context += `${i + 1}. ${obj.objetivo}
`;
    });
  }

  // ─── Priorities ───
  if (projectData.project_priorities?.length > 0) {
    context += `
PRIORITIES: ${projectData.project_priorities.map((p: any) => p.prioridade).join(', ')}
`;
  }

  // ─── Scope Areas ───
  if (projectData.project_scope_areas?.length > 0) {
    context += `
SCOPE AREAS: ${projectData.project_scope_areas.map((a: any) => a.area).join(', ')}
`;
  }

  context += `
═══════════════════════════════════
INSTRUCTIONS
═══════════════════════════════════
- Answer questions about this project based on the structured data above
- If asked about task progress, reference the deliverable/task breakdown
- If asked about team, reference team members and their roles
- Provide insights, risks, and recommendations when appropriate
- If information is not available, say so clearly
`;

  return context;
}

/**
 * Processa a conversa com o assistente IA via Lovable AI Gateway
 */
async function processChat(messages: any[], projectData: any, documentContext?: string): Promise<Response> {
  const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
  if (!LOVABLE_API_KEY) {
    return createErrorResponse("LOVABLE_API_KEY is not configured", 500);
  }

  secureLog('Project chat request', { 
    projectName: projectData?.nome, 
    messagesCount: messages?.length,
    hasDocContext: !!documentContext,
  });

  // Load custom prompt from settings
  const customPrompt = await getCustomSystemPrompt();
  const projectContext = buildProjectContext(projectData);
  
  let fullSystemPrompt = customPrompt 
    ? customPrompt + '\n\n' + projectContext 
    : projectContext;

  // Inject RAG document context if provided
  if (documentContext && documentContext.trim().length > 0) {
    fullSystemPrompt += `

═══════════════════════════════════
DOCUMENT CONTEXT (from vectorized project files)
═══════════════════════════════════
The following text excerpts were retrieved from the project's uploaded documents
using semantic search. Use this information to answer questions about document
contents. Always mention which document a piece of information comes from.

${documentContext}

═══════════════════════════════════
END OF DOCUMENT CONTEXT
═══════════════════════════════════
`;
  }

  try {
    const response = await fetch(LOVABLE_AI_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: DEFAULT_MODEL,
        messages: [
          { role: "system", content: fullSystemPrompt },
          ...messages,
        ],
        stream: false,
      }),
    });

    if (!response.ok) {
      if (response.status === 429) {
        return createErrorResponse("Rate limit exceeded. Please try again later.", 429);
      }
      if (response.status === 402) {
        return createErrorResponse("AI credits exhausted. Please add funds.", 402);
      }
      if (response.status === 401) {
        secureLog("Lovable AI key is invalid", {});
        return createErrorResponse("AI service configuration error.", 500);
      }
      secureLog("Lovable AI error", { status: response.status });
      return createErrorResponse("AI gateway error", 500);
    }

    const data = await response.json();
    const content = data.choices?.[0]?.message?.content || 'Unable to generate response.';
    
    return createSuccessResponse({ content, response: content });
  } catch (error) {
    secureLog("Project chat error", { error: error instanceof Error ? error.message : "Unknown" });
    return createErrorResponse(
      error instanceof Error ? error.message : "Unknown error",
      500
    );
  }
}

/**
 * Processa a conversa com pesquisa web via OpenAI gpt-5-search-api
 */
/**
 * Web search via Perplexity sonar-pro (mesma stack do standalone-chat).
 * Substituiu o gpt-5-search-api da OpenAI, que vinha falhando consistentemente.
 */
async function processWebSearch(messages: any[], projectData: any): Promise<Response> {
  const PERPLEXITY_API_KEY = Deno.env.get("PERPLEXITY_API_KEY");
  if (!PERPLEXITY_API_KEY) {
    secureLog('No PERPLEXITY_API_KEY, falling back to normal chat');
    return await processChat(messages, projectData);
  }

  const sanitizedMessages = (messages || []).map((m: any) => ({
    role: m.role === 'assistant' ? 'assistant' : 'user',
    content: typeof m.content === 'string' ? m.content : String(m.content || ''),
  })).filter((m: any) => m.content.trim().length > 0);

  if (sanitizedMessages.length === 0) {
    return createErrorResponse("No valid messages provided", 400);
  }

  secureLog('Project web search request (Perplexity sonar-pro)', {
    projectName: projectData?.nome,
    messagesCount: sanitizedMessages.length,
  });

  const customPrompt = await getCustomSystemPrompt();
  const projectContext = buildProjectContext(projectData);
  const systemPrompt = (customPrompt ? customPrompt + '\n\n' : '') + projectContext + `

You have LIVE web search capabilities in this call. Behavior rules:
- ALWAYS answer directly with real data fetched from the web. Never say "I can't browse" or "I don't have real-time data".
- Include specific numbers, prices, dates, names and facts from the live search.
- Always cite sources as [Source Title](URL).
- Use **bold** for key terms, bullets for lists, ### headers for long sections, short paragraphs.
- Respond in the same language the user writes in.`;

  try {
    const response = await fetch("https://api.perplexity.ai/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${PERPLEXITY_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "sonar-pro",
        messages: [
          { role: "system", content: systemPrompt },
          ...sanitizedMessages,
        ],
        temperature: 0.2,
        return_related_questions: false,
      }),
    });

    if (!response.ok) {
      const errorBody = await response.text();
      secureLog("Perplexity Web Search error", { status: response.status, body: errorBody.substring(0, 300) });
      if (response.status === 429) return createErrorResponse("Rate limit exceeded. Please try again later.", 429);
      // Any other failure: fallback to normal chat
      return await processChat(messages, projectData);
    }

    const data = await response.json();
    const content: string = data.choices?.[0]?.message?.content || 'Unable to generate response.';
    const citations: string[] = Array.isArray(data.citations) ? data.citations : [];

    let finalContent = content;
    if (citations.length > 0) {
      finalContent += '\n\n---\n**Sources:**\n';
      citations.forEach((url, i) => {
        try {
          const host = new URL(url).hostname.replace(/^www\./, '');
          finalContent += `${i + 1}. [${host}](${url})\n`;
        } catch {
          finalContent += `${i + 1}. ${url}\n`;
        }
      });
    }

    return createSuccessResponse({ content: finalContent, response: finalContent });
  } catch (error) {
    secureLog("Web search error", { error: error instanceof Error ? error.message : "Unknown" });
    return await processChat(messages, projectData);
  }
}

const handler = createEntityHandler({
  entityName: 'project-chat',
  handlers: {
    enviar: handleEnviar,
  },
});

Deno.serve(handler);
