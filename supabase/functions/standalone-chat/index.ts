/**
 * STANDALONE-CHAT - Edge Function for standalone Chat Brain (no project context)
 * 
 * Supports free-form AI chat with optional agent selection.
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

/**
 * Handler para envio de mensagem no chat standalone
 */
async function handleEnviar(context: RequestContext): Promise<Response> {
  const { body } = context;
  const { messages, agentId } = body;
  
  return await processChat(messages, agentId);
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
 * Processa a conversa com o assistente IA
 */
async function processChat(messages: any[], agentId?: string): Promise<Response> {
  const OPENAI_API_KEY = Deno.env.get("OPENAI_API_KEY");
  if (!OPENAI_API_KEY) {
    return createErrorResponse("OPENAI_API_KEY is not configured", 500);
  }

  secureLog('Standalone chat request', { 
    agentId: agentId || 'general',
    messagesCount: messages?.length 
  });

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

  // If an agent is selected, use its prompt
  if (agentId) {
    const agentPrompt = await getAgentPrompt(agentId);
    if (agentPrompt) {
      systemPrompt = agentPrompt + `\n\nFORMATTING RULES (MANDATORY):
- Always use **bold** for important terms.
- Use bullet points for lists.
- Use ### headers for long responses.
- Keep paragraphs short.
- Respond in the same language the user writes in.`;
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
        model: "gpt-4o",
        messages: [
          { role: "system", content: systemPrompt },
          ...messages,
        ],
        stream: false,
      }),
    });

    if (!response.ok) {
      if (response.status === 429) {
        return createErrorResponse("Rate limit exceeded. Please try again later.", 429);
      }
      if (response.status === 401) {
        secureLog("OpenAI API key is invalid", {});
        return createErrorResponse("AI service configuration error.", 500);
      }
      secureLog("OpenAI API error", { status: response.status });
      return createErrorResponse("OpenAI API error", 500);
    }

    const data = await response.json();
    const content = data.choices?.[0]?.message?.content || 'Unable to generate response.';
    
    return createSuccessResponse({ content, response: content });
  } catch (error) {
    secureLog("Standalone chat error", { error: error instanceof Error ? error.message : "Unknown" });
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
