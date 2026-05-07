/**
 * STANDALONE-CHAT - Edge Function for standalone Chat Brain (no project context)
 * 
 * Supports free-form AI chat with optional agent selection.
 * Uses Lovable AI Gateway (openai/gpt-5.2) by default.
 * Auto-detects when web search is needed based on user query.
 * Uses entityApi pattern via baseHandler.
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
 * Usa uma chamada rápida ao AI Gateway para decidir.
 */
async function needsWebSearch(messages: any[]): Promise<boolean> {
  const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
  if (!LOVABLE_API_KEY) return false;
  
  // Also check if OpenAI key exists — no point classifying if we can't search
  const OPENAI_API_KEY = Deno.env.get("OPENAI_API_KEY");
  if (!OPENAI_API_KEY) return false;

  const lastUserMsg = [...messages].reverse().find((m: any) => m.role === 'user');
  if (!lastUserMsg) return false;

  try {
    const response = await fetch(LOVABLE_AI_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: 'google/gemini-3-flash-preview',
        messages: [
          {
            role: "system",
            content: `You are a classifier. Decide if the user's message requires a REAL-TIME web search to answer properly. Reply ONLY "YES" or "NO".

Answer YES if the query:
- Asks about current events, news, prices, weather, stock market, sports scores
- Asks "what is the latest...", "what happened today/recently..."
- Needs up-to-date factual data that changes frequently
- Asks to find/search something on the internet
- Asks about specific companies' current status, recent announcements
- Mentions "search", "look up", "find online", "pesquisar", "buscar na internet"

Answer NO if the query:
- Is a general knowledge question answerable without real-time data
- Asks for creative writing, brainstorming, code help, translations
- Is about concepts, definitions, historical facts
- Is conversational (greetings, follow-ups on previous messages)
- References documents or files already provided in context
- Is about analysis or strategy that doesn't need live data`
          },
          { role: "user", content: lastUserMsg.content }
        ],
        max_tokens: 3,
        temperature: 0,
      }),
    });

    if (!response.ok) return false;
    const data = await response.json();
    const answer = (data.choices?.[0]?.message?.content || '').trim().toUpperCase();
    secureLog('Auto web search classification', { answer, query: String(lastUserMsg.content).substring(0, 80) });
    return answer === 'YES';
  } catch (err) {
    secureLog('Web search classification error', { error: err instanceof Error ? err.message : 'unknown' });
    return false;
  }
}

/**
 * Handler para envio de mensagem no chat standalone
 */
async function handleEnviar(context: RequestContext): Promise<Response> {
  const { body } = context;
  const { messages, agentId, documentContext } = body;
  
  // Auto-detect if web search is needed
  const shouldSearch = await needsWebSearch(messages);
  
  if (shouldSearch) {
    secureLog('Auto-routing to web search');
    return await processWebSearch(messages, agentId);
  }
  return await processChat(messages, agentId, documentContext);
}

/**
 * Busca o prompt customizado da tabela system_settings
 */
async function getCustomSystemPrompt(): Promise<string> {
  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, supabaseKey);
    const { data } = await supabase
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
 * Busca o prompt de um agente específico
 */
async function getAgentPrompt(agentId: string): Promise<string | null> {
  const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
  const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const supabase = createClient(supabaseUrl, supabaseKey);

  const { data } = await supabase
    .from('agents')
    .select('name, prompt, description, capabilities')
    .eq('id', agentId)
    .single();

  if (!data) return null;

  return `You are "${data.name}", an AI assistant.
${data.description ? `Description: ${data.description}` : ''}
${data.prompt ? `\nSpecific instructions:\n${data.prompt}` : ''}
${data.capabilities?.length ? `\nCapabilities: ${data.capabilities.join(', ')}` : ''}`;
}

/**
 * Processa a conversa com o assistente IA via Lovable AI Gateway
 */
async function processChat(messages: any[], agentId?: string, documentContext?: string): Promise<Response> {
  const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
  if (!LOVABLE_API_KEY) {
    return createErrorResponse("LOVABLE_API_KEY is not configured", 500);
  }

  secureLog('Standalone chat request', { 
    agentId: agentId || 'general',
    messagesCount: messages?.length 
  });

  // Load custom prompt from settings
  const customPrompt = await getCustomSystemPrompt();

  let systemPrompt = `You are Chat Brain, a versatile AI assistant. You help users with any topic — strategy, writing, analysis, brainstorming, coding, research, and more.

FORMATTING RULES (MANDATORY):
- Always use **bold** (double asterisks) for important terms, names, numbers, percentages, statuses and key concepts.
- Use bullet points (- or •) for lists.
- Use numbered lists (1. 2. 3.) for sequential steps.
- Use ### headers for sections when the response is long.
- Keep paragraphs short (2-3 sentences max).

INTERACTIVE CHARTS:
When the user asks to "show a chart", "show a graph", or any data visualization, output:

\`\`\`chart
{"type":"bar","title":"Chart Title","data":[{"name":"Label1","value":10},{"name":"Label2","value":20}],"xKey":"name","yKeys":["value"]}
\`\`\`

Supported chart types: "bar", "line", "pie".

IMAGES:
- If you reference an image URL, place it on its own line: https://example.com/image.png

LINKS:
- Place URLs on their own line for rich preview cards.

Be helpful, concise, and professional. Respond in the same language the user writes in.`;

  // Prepend custom prompt if configured
  if (customPrompt) {
    systemPrompt = customPrompt + '\n\n' + systemPrompt;
  }

  // If an agent is selected, use its prompt
  if (agentId) {
    const agentPrompt = await getAgentPrompt(agentId);
    if (agentPrompt) {
      systemPrompt = (customPrompt ? customPrompt + '\n\n' : '') + agentPrompt + `\n\nFORMATTING RULES (MANDATORY):
- Always use **bold** for important terms.
- Use bullet points for lists.
- Use ### headers for long responses.
- Keep paragraphs short.
- Respond in the same language the user writes in.`;
    }
  }

  // Inject document context from vectorized documents
  if (documentContext && typeof documentContext === 'string' && documentContext.length > 0) {
    systemPrompt += `\n\n--- DOCUMENT CONTEXT (from user's vectorized documents) ---\n${documentContext}\n--- END DOCUMENT CONTEXT ---\n\nUse the document context above to answer questions when relevant. Always attribute information to the source document when possible.`;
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
          { role: "system", content: systemPrompt },
          ...messages,
        ],
        stream: false,
      }),
    });

    if (!response.ok) {
      const errorBody = await response.text().catch(() => '');
      secureLog("Lovable AI non-OK response", { status: response.status, body: errorBody.substring(0, 300) });
      if (response.status === 429) {
        return createErrorResponse("Rate limit exceeded. Please try again later.", 429);
      }
      if (response.status === 402) {
        return createErrorResponse("AI credits exhausted. Please add funds in Settings > Workspace > Usage.", 402);
      }
      if (response.status === 401) {
        return createErrorResponse("AI service configuration error.", 500);
      }
      return createErrorResponse(`AI gateway error (${response.status})`, 500);
    }

    const data = await response.json();
    const content = data.choices?.[0]?.message?.content;
    
    if (!content) {
      secureLog("Lovable AI empty content", { 
        hasChoices: !!data.choices, 
        choicesLength: data.choices?.length,
        firstChoice: data.choices?.[0] ? JSON.stringify(data.choices[0]).substring(0, 200) : 'none',
        responseKeys: Object.keys(data).join(','),
      });
      return createErrorResponse("AI returned empty response. Please try again.", 500);
    }
    
    return createSuccessResponse({ content, response: content });
  } catch (error) {
    secureLog("Standalone chat error", { error: error instanceof Error ? error.message : "Unknown" });
    return createErrorResponse(
      error instanceof Error ? error.message : "Unknown error",
      500
    );
  }
}

/**
 * Processa a conversa com pesquisa web via OpenAI Web Search (gpt-5-search-api)
 */
async function processWebSearch(messages: any[], agentId?: string): Promise<Response> {
  const OPENAI_API_KEY = Deno.env.get("OPENAI_API_KEY");
  if (!OPENAI_API_KEY) {
    return createErrorResponse("OPENAI_API_KEY is not configured. Web search is unavailable.", 500);
  }

  secureLog('Standalone web search request (OpenAI)', { 
    agentId: agentId || 'general',
    messagesCount: messages?.length 
  });

  const sanitizedMessages = (messages || []).map((m: any) => ({
    role: m.role === 'assistant' ? 'assistant' : 'user',
    content: String(m.content || ''),
  })).filter((m: any) => m.content.trim().length > 0);

  if (sanitizedMessages.length === 0) {
    return createErrorResponse("No valid messages provided", 400);
  }

  // Load custom prompt
  const customPrompt = await getCustomSystemPrompt();

  let systemPrompt = `You are Chat Brain with web search capabilities. You search the internet for the most up-to-date information and provide answers with sourced citations.

FORMATTING RULES (MANDATORY):
- Always use **bold** for important terms, names, numbers, percentages, statuses and key concepts.
- Use bullet points (- or •) for lists.
- Use numbered lists (1. 2. 3.) for sequential steps.
- Use ### headers for sections when the response is long.
- Keep paragraphs short (2-3 sentences max).
- Always include source URLs when referencing web information.
- Format sources as: [Source Title](URL)

Be helpful, concise, and professional. Respond in the same language the user writes in.`;

  if (customPrompt) {
    systemPrompt = customPrompt + '\n\n' + systemPrompt;
  }

  if (agentId) {
    const agentPrompt = await getAgentPrompt(agentId);
    if (agentPrompt) {
      systemPrompt = (customPrompt ? customPrompt + '\n\n' : '') + agentPrompt + `\n\nYou have web search capabilities. Include source URLs in your answers.
FORMATTING RULES: Use **bold**, bullet points, ### headers, and short paragraphs.
Respond in the same language the user writes in.`;
    }
  }

  try {
    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${OPENAI_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "gpt-5-search-api",
        web_search_options: {},
        messages: [
          { role: "system", content: systemPrompt },
          ...sanitizedMessages,
        ],
      }),
    });

    if (!response.ok) {
      const errorBody = await response.text();
      secureLog("OpenAI Web Search error", { status: response.status, body: errorBody.substring(0, 200) });
      if (response.status === 429) {
        return createErrorResponse("Rate limit exceeded. Please try again later.", 429);
      }
      return createErrorResponse("Web search error: " + response.status, 500);
    }

    const data = await response.json();
    const choice = data.choices?.[0]?.message;
    const content = choice?.content || 'Unable to generate response.';
    
    // Extract url_citation annotations from OpenAI response
    const annotations = choice?.annotations || [];
    let finalContent = content;
    
    if (annotations.length > 0) {
      const uniqueSources = new Map<string, string>();
      for (const ann of annotations) {
        if (ann.type === 'url_citation' && ann.url) {
          uniqueSources.set(ann.url, ann.title || ann.url);
        }
      }
      if (uniqueSources.size > 0) {
        finalContent += '\n\n---\n**Sources:**\n';
        let i = 1;
        for (const [url, title] of uniqueSources) {
          finalContent += `${i}. [${title}](${url})\n`;
          i++;
        }
      }
    }
    
    return createSuccessResponse({ content: finalContent, response: finalContent });
  } catch (error) {
    secureLog("Web search error", { error: error instanceof Error ? error.message : "Unknown" });
    return createErrorResponse(
      error instanceof Error ? error.message : "Unknown error",
      500
    );
  }
}

const handler = createEntityHandler({
  entityName: 'standalone-chat',
  handlers: {
    enviar: handleEnviar,
  },
});

Deno.serve(handler);
