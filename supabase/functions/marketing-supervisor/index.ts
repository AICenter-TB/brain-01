import "https://deno.land/x/xhr@0.1.0/mod.ts";
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const supabase = createClient(
  Deno.env.get('SUPABASE_URL') ?? '',
  Deno.env.get('SUPABASE_ANON_KEY') ?? '',
);

const openAIApiKey = Deno.env.get('OPENAI_API_KEY');

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { message, sessionId, userId } = await req.json();
    console.log('Supervisor received:', { message, sessionId, userId });

    // Obter o contexto da sessão
    const { data: session } = await supabase
      .from('marketing_sessions')
      .select('*')
      .eq('id', sessionId)
      .single();

    // Obter plannings existentes
    const { data: plannings } = await supabase
      .from('marketing_plannings')
      .select('*')
      .eq('session_id', sessionId)
      .order('created_at', { ascending: false });

    // Obter conteúdos existentes
    const { data: contents } = await supabase
      .from('marketing_contents')
      .select('*')
      .eq('session_id', sessionId)
      .order('created_at', { ascending: false });

    // Construir contexto para o supervisor
    const contextPrompt = `
Você é o Supervisor de Marketing, responsável por coordenar todos os agentes de marketing.

Contexto da Sessão:
- Título: ${session?.title || 'Nova Sessão'}
- Descrição: ${session?.description || 'Não informado'}
- Status: ${session?.status}

Plannings Existentes: ${plannings?.length || 0}
Conteúdos Existentes: ${contents?.length || 0}

Agentes Disponíveis:
1. Planning Agent - Cria estratégias de marketing
2. Social Media Agent - Desenvolve conteúdo para redes sociais
3. Newsletter Agent - Cria newsletters

Sua função:
- Analisar a solicitação do usuário
- Decidir qual agente deve ser acionado
- Coordenar o fluxo de trabalho
- Fornecer resumos e próximos passos

Mensagem do usuário: "${message}"

Responda de forma direta, identificando qual próxima ação deve ser tomada e por qual agente.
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
            content: 'Você é um supervisor de marketing inteligente que coordena agentes especializados.' 
          },
          { 
            role: 'user', 
            content: contextPrompt 
          }
        ],
        max_tokens: 500,
        temperature: 0.7,
      }),
    });

    const data = await response.json();
    const supervisorResponse = data.choices[0].message.content;

    // Salvar interação
    await supabase
      .from('agent_interactions')
      .insert({
        session_id: sessionId,
        agent_type: 'supervisor',
        message: {
          user_message: message,
          supervisor_response: supervisorResponse,
          context: { plannings: plannings?.length, contents: contents?.length }
        }
      });

    console.log('Supervisor response generated successfully');

    return new Response(JSON.stringify({ 
      response: supervisorResponse,
      nextAction: 'determine_next_step',
      sessionId 
    }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });

  } catch (error) {
    console.error('Error in marketing supervisor:', error);
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});