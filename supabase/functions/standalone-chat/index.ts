/**
 * STANDALONE-CHAT - Edge Function for standalone Chat Brain (no project context)
 * 
 * Supports free-form AI chat with optional agent selection.
 * Uses Lovable AI Gateway (openai/gpt-5.2) by default.
 * Auto-detects when web search is needed and routes to OpenAI gpt-5-search-api.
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
 * Usa keyword heuristics first, then AI fallback for ambiguous cases.
 */
async function needsWebSearch(messages: any[]): Promise<boolean> {
  const lastUserMsg = [...messages].reverse().find((m: any) => m.role === 'user');
  if (!lastUserMsg) return false;
  const text = String(lastUserMsg.content || '').toLowerCase();

  // Check if OpenAI key is available for web search
  const hasOpenAI = !!Deno.env.get("OPENAI_API_KEY");
  if (!hasOpenAI) return false;

  // Quick keyword-based detection (no API call needed)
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
 * Handler para envio de mensagem no chat standalone
 */
const ALLOWED_MODELS = new Set([
  'openai/gpt-5',
  'openai/gpt-5.2',
  'openai/gpt-5-mini',
  'google/gemini-2.5-pro',
  'google/gemini-2.5-flash',
]);

async function handleEnviar(context: RequestContext): Promise<Response> {
  const { body } = context;
  const { messages, agentId, documentContext, images, model: requestedModel } = body;
  const model = ALLOWED_MODELS.has(requestedModel) ? requestedModel : DEFAULT_MODEL;

  const hasImages = Array.isArray(images) && images.length > 0;

  // If images are attached, transform last user message into multimodal format
  let finalMessages = messages;
  if (hasImages) {
    const msgs = [...(messages || [])];
    for (let i = msgs.length - 1; i >= 0; i--) {
      if (msgs[i]?.role === 'user') {
        const textContent = String(msgs[i].content || '');
        const parts: any[] = [];
        if (textContent.trim()) parts.push({ type: 'text', text: textContent });
        for (const url of images) {
          if (typeof url === 'string' && url.startsWith('data:image/')) {
            parts.push({ type: 'image_url', image_url: { url } });
          }
        }
        msgs[i] = { role: 'user', content: parts };
        break;
      }
    }
    finalMessages = msgs;
  }

  // Skip web search when images attached (multimodal not compatible)
  const shouldSearch = hasImages ? false : await needsWebSearch(messages);

  if (shouldSearch) {
    secureLog('Auto-routing to web search (OpenAI)');
    return await processWebSearch(messages, agentId);
  }
  return await processChat(finalMessages, agentId, documentContext, model);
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
async function processChat(messages: any[], agentId?: string, documentContext?: string, model?: string): Promise<Response> {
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

IMPORTANT BEHAVIOR RULES:
- ALWAYS answer the user's question directly and fully. Do NOT refuse to provide factual, educational, or publicly available information.
- Do NOT claim copyright restrictions on public domain content such as national anthems, classic poems, laws, or historical texts. Provide them in full when asked.
- If you don't have real-time data (prices, weather, news), explain that you don't have access to live data and suggest where to check, but still provide the best answer you can from your training data.
- Never respond with excessive disclaimers or refusals. Be helpful and direct.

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
      systemPrompt = (customPrompt ? customPrompt + '\n\n' : '') + agentPrompt + `\n\nIMPORTANT: Always answer questions directly and fully. Never refuse publicly available information.
FORMATTING RULES (MANDATORY):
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
        model: model || DEFAULT_MODEL,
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
 * Processa a conversa com pesquisa web via Perplexity Sonar.
 * Mais confiável que gpt-5-search-api (que vinha falhando e caindo no fallback).
 */
async function processWebSearch(messages: any[], agentId?: string): Promise<Response> {
  const PERPLEXITY_API_KEY = Deno.env.get("PERPLEXITY_API_KEY");
  if (!PERPLEXITY_API_KEY) {
    secureLog('No PERPLEXITY_API_KEY, falling back to normal chat');
    return await processChat(messages, agentId);
  }

  secureLog('Standalone web search request (Perplexity sonar)', {
    agentId: agentId || 'general',
    messagesCount: messages?.length,
  });

  const sanitizedMessages = (messages || []).map((m: any) => ({
    role: m.role === 'assistant' ? 'assistant' : 'user',
    content: typeof m.content === 'string' ? m.content : String(m.content || ''),
  })).filter((m: any) => m.content.trim().length > 0);

  if (sanitizedMessages.length === 0) {
    return createErrorResponse("No valid messages provided", 400);
  }

  const customPrompt = await getCustomSystemPrompt();

  let systemPrompt = `You are Chat Brain with live web search capabilities. You have direct access to real-time information from the internet right now.

IMPORTANT BEHAVIOR RULES:
- ALWAYS answer the user's question directly and fully with real data fetched from the web.
- NEVER say "I don't have real-time data" or "I can't browse" — you DO have web access in this call.
- Include specific numbers, prices, dates, names and facts from the live search.
- Always cite sources with URLs.

FORMATTING RULES (MANDATORY):
- Use **bold** for important terms, names, numbers, percentages, statuses and key concepts.
- Use bullet points for lists, numbered lists for steps, ### headers for long sections.
- Keep paragraphs short (2-3 sentences max).
- Format sources as: [Source Title](URL).

Respond in the same language the user writes in.`;

  if (customPrompt) systemPrompt = customPrompt + '\n\n' + systemPrompt;

  if (agentId) {
    const agentPrompt = await getAgentPrompt(agentId);
    if (agentPrompt) {
      systemPrompt = (customPrompt ? customPrompt + '\n\n' : '') + agentPrompt +
        `\n\nYou have live web search via Perplexity. Always include source URLs. Use **bold**, bullets, ### headers, short paragraphs. Match the user's language.`;
    }
  }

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
      if (response.status === 402 || response.status === 403) {
        secureLog('Perplexity credits/auth issue, falling back to normal chat');
        return await processChat(messages, agentId);
      }
      // Fallback to normal chat on any other error
      return await processChat(messages, agentId);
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
    return await processChat(messages, agentId);
  }
}

const handler = createEntityHandler({
  entityName: 'standalone-chat',
  handlers: {
    enviar: handleEnviar,
  },
});

Deno.serve(handler);
