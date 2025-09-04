import "https://deno.land/x/xhr@0.1.0/mod.ts";
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

// Cliente com service role para operações privilegiadas
const supabaseSystem = createClient(
  Deno.env.get('SUPABASE_URL') ?? '',
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
);

const openAIApiKey = Deno.env.get('OPENAI_API_KEY');

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    // Cliente autenticado com JWT do request
    const supabaseAuth = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_ANON_KEY') ?? '',
      { 
        global: { 
          headers: { Authorization: req.headers.get('Authorization')! } 
        } 
      }
    );

    const { prompt, sessionId } = await req.json();
    console.log('Planning agent received:', { prompt, sessionId });

    // Validar se o session_id pertence ao usuário autenticado (agora com JWT)
    const { data: session, error: sessionError } = await supabaseAuth
      .from('marketing_sessions')
      .select('id, user_id')
      .eq('id', sessionId)
      .single();

    if (sessionError || !session) {
      console.error('Session validation failed:', sessionError);
      return new Response(JSON.stringify({ 
        error: 'Sessão inválida ou não autorizada',
        details: sessionError?.message 
      }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const planningPrompt = `
Você é o Planning Agent, especialista em criar estratégias de marketing digital.

Sua tarefa é criar um plano de marketing completo e estruturado baseado na solicitação:
"${prompt}"

O plano deve incluir:
1. Objetivos Principais
2. Público-Alvo
3. Canais de Marketing
4. Estratégias de Conteúdo
5. Cronograma Sugerido
6. Métricas de Sucesso
7. Orçamento Estimado (se aplicável)
8. Próximos Passos

Seja específico, prático e forneça sugestões acionáveis. O plano será usado pelos outros agentes (Social Media e Newsletter) para criar conteúdo.
`;

    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${openAIApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'gpt-4o-mini',
        messages: [
          { 
            role: 'system', 
            content: 'Você é um especialista em planejamento estratégico de marketing digital.' 
          },
          { 
            role: 'user', 
            content: planningPrompt 
          }
        ],
        max_tokens: 1500,
        temperature: 0.7,
      }),
    });

    const data = await response.json();
    const planContent = data.choices[0].message.content;

    // Salvar planning no banco usando service role
    const { data: planning, error } = await supabaseSystem
      .from('marketing_plannings')
      .insert({
        session_id: sessionId,
        content: {
          planning: planContent,
          prompt: prompt,
          generated_at: new Date().toISOString()
        },
        status: 'draft'
      })
      .select()
      .single();

    if (error) {
      console.error('Planning insert error:', error);
      return new Response(JSON.stringify({ 
        error: `Database error: ${error.message}`,
        details: error
      }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Salvar interação usando service role - sem RLS
    const { error: interactionError } = await supabaseSystem
      .from('agent_interactions')
      .insert({
        session_id: sessionId,
        agent_type: 'planning',
        message: {
          prompt: prompt,
          planning_id: planning.id,
          content_preview: planContent.substring(0, 200) + '...'
        }
      });

    if (interactionError) {
      console.error('Interaction insert error:', interactionError);
      // Não falhar por causa de interação, continuar processo
    }

    // Salvar no marketing_contents também
    const { error: contentError } = await supabaseSystem
      .from('marketing_contents')
      .insert({
        session_id: sessionId,
        planning_id: planning.id,
        type: 'planning',
        title: 'Plano de Marketing Estratégico',
        content: {
          planning: planContent,
          prompt: prompt
        },
        status: 'draft'
      });

    if (contentError) {
      console.error('Content insert error:', contentError);
      // Não falhar por causa disso, continuar processo
    }

    console.log('Planning generated and saved successfully');

    return new Response(JSON.stringify({ 
      success: true,
      planning: planContent,
      planningId: planning.id,
      status: 'completed',
      sessionId,
      message: 'Planning estratégico gerado com sucesso! Pronto para revisar e iterar.',
      timestamp: new Date().toISOString()
    }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });

  } catch (error) {
    console.error('Error in planning agent:', error);
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});