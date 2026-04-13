import "https://deno.land/x/xhr@0.1.0/mod.ts";
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.39.3';
import { 
  getAllSecurityHeaders, 
  createOptionsResponse, 
  createErrorResponse,
  validateRequiredFields,
  isValidUUID,
  secureLog 
} from '../_shared/security.ts'

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return createOptionsResponse()
  }

  try {
    const requestBody = await req.json()
    const { projectId, query, blocks, messages } = requestBody
    
    // Validar campos obrigatórios
    const validation = validateRequiredFields(requestBody, ['projectId', 'query'])
    if (!validation.valid) {
      return createErrorResponse(`Campos obrigatórios ausentes: ${validation.missingFields.join(', ')}`, 400)
    }

    // Validar formato UUID
    if (!isValidUUID(projectId)) {
      return createErrorResponse('Formato de projectId inválido', 400)
    }

    const LOVABLE_API_KEY = Deno.env.get('LOVABLE_API_KEY');
    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

    if (!LOVABLE_API_KEY || !supabaseUrl || !supabaseKey) {
      throw new Error('Missing required environment variables');
    }

    secureLog('Intelligent chat request', { projectId, blocksCount: blocks?.length })

    const supabase = createClient(supabaseUrl, supabaseKey);

    // Buscar embeddings das mensagens
    const { data: messageEmbeddings } = await supabase
      .from('message_embeddings')
      .select('message_id, embedding')
      .in('message_id', messages?.map((m: any) => m.id) || []);

    // Contexto das mensagens
    const messagesContext = messages
      ?.map((m: any) => `[${m.profiles?.display_name || 'Usuário'}]: ${m.content}`)
      .join('\n') || '';

    const blocksContext = blocks
      ?.map((b: any) => `Bloco: ${b.name} - ${b.description || 'Sem descrição'}`)
      .join('\n') || '';

    const response = await fetch('https://ai.gateway.lovable.dev/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${LOVABLE_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'openai/gpt-5.2',
        messages: [
          {
            role: 'system',
            content: `Você é um assistente IA que analisa conversas em blocos de mensagens de projetos.

BLOCOS DISPONÍVEIS:
${blocksContext}

MENSAGENS RECENTES:
${messagesContext}

Responda perguntas sobre as conversas de forma clara e objetiva.`
          },
          {
            role: 'user',
            content: query
          }
        ],
        temperature: 0.7,
        max_tokens: 500
      }),
    });

    if (!response.ok) {
      if (response.status === 429) {
        return createErrorResponse('Rate limit exceeded. Please try again later.', 429);
      }
      if (response.status === 401) {
        secureLog('OpenAI API key is invalid', {});
        return createErrorResponse('AI service configuration error.', 500);
      }
      secureLog('OpenAI API error', { status: response.status });
      throw new Error('Failed to generate response');
    }

    const data = await response.json();
    const aiResponse = data.choices[0].message.content;

    return new Response(
      JSON.stringify({ response: aiResponse }),
      { headers: { ...getAllSecurityHeaders(), 'Content-Type': 'application/json' } }
    );
  } catch (error) {
    secureLog('Error in intelligent-chat', { error: error instanceof Error ? error.message : 'Unknown' });
    return createErrorResponse('An error occurred while processing your request', 500);
  }
});
