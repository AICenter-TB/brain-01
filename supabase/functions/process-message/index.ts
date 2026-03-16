import "https://deno.land/x/xhr@0.1.0/mod.ts";
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  'Access-Control-Allow-Origin': 'https://brain.thebakery.com',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { content } = await req.json();
    const OPENAI_API_KEY = Deno.env.get('OPENAI_API_KEY');

    if (!OPENAI_API_KEY) {
      throw new Error('OPENAI_API_KEY not configured');
    }

    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${OPENAI_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'gpt-4o',
        messages: [
          {
            role: 'system',
            content: `Você é um assistente que formata mensagens de chat de forma MÍNIMA e CONSERVADORA. 

REGRAS CRÍTICAS:
- NUNCA mude o sentido ou conteúdo da mensagem
- NUNCA reescreva ou parafraseie o que o usuário escreveu
- APENAS faça correções LEVES de português (erros de digitação, pontuação básica)
- Se a mensagem tiver itens, PODE numerar ou organizar com bullets
- Adicione UM emoji relevante no INÍCIO da mensagem

IMPORTANTE: Mantenha o máximo possível do texto original. Sua função é apenas polir levemente, não reescrever.

Retorne APENAS a mensagem formatada, começando com o emoji.`
          },
          {
            role: 'user',
            content: content
          }
        ],
        temperature: 0.7,
        max_tokens: 200
      }),
    });

    if (!response.ok) {
      if (response.status === 429) {
        return new Response(
          JSON.stringify({ error: 'Rate limit exceeded. Please try again later.' }),
          { status: 429, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }
      if (response.status === 401) {
        console.error('OpenAI API key is invalid');
        return new Response(
          JSON.stringify({ error: 'AI service configuration error.' }),
          { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }
      console.error('OpenAI API error occurred');
      throw new Error('Failed to process message');
    }

    const data = await response.json();
    const processedMessage = data.choices[0].message.content;

    return new Response(
      JSON.stringify({ processedMessage }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (error) {
    console.error('Error in process-message function');
    return new Response(
      JSON.stringify({ error: 'An error occurred while processing your request' }),
      { 
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      }
    );
  }
});
