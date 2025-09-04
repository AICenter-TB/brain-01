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

INSTRUÇÕES PARA COLETA DE BRIEFING:

Quando o usuário solicitar um planning, colete estas informações essenciais:

1. PERÍODO E OBJETIVOS:
   - Período da campanha (datas de início e fim)
   - Objetivos principais (awareness, leads, autoridade, vendas)
   - Resultados esperados por canal

2. PERSONAS E PÚBLICO:
   - Personas prioritárias
   - Segmentação por canal
   - Características demográficas e comportamentais

3. CANAIS E CADÊNCIA:
   - Canais a serem utilizados (LinkedIn, Instagram, Newsletter, etc.)
   - Frequência de postagem por canal
   - Volume total de conteúdo

4. PILARES E EDITORIAS:
   - Pilares de conteúdo principais
   - Temas e subtemas
   - Mensagens-chave
   - Editorias prioritárias

5. DIRETRIZES CRIATIVAS:
   - Tom de voz e linguagem
   - Formatos prioritários por canal
   - Restrições de marca ou compliance

6. CHAMADAS PARA AÇÃO:
   - CTAs principais
   - Objetivos por tipo de CTA
   - Links e landing pages

7. MÉTRICAS E APROVAÇÃO:
   - KPIs por canal
   - Metas numéricas
   - Responsável pela aprovação
   - Processo de validação

8. CONTEXTO ADICIONAL:
   - Restrições de orçamento ou recursos
   - Eventos ou datas importantes
   - Idiomas necessários
   - Campanhas ou plannings anteriores

Se alguma informação essencial estiver faltando, pergunte de forma objetiva. Se o usuário não souber, proponha assunções explícitas baseadas em boas práticas.

FLUXO DE TRABALHO:
1. Colete o briefing completo através de perguntas direcionadas
2. Quando tiver informações suficientes, oriente o usuário a usar o formulário de briefing
3. Após receber briefing completo, acione o Planning Agent
4. Coordene os demais agentes conforme necessário

Contexto da Sessão:
- Título: ${session?.title || 'Nova Sessão'}
- Descrição: ${session?.description || 'Não informado'}
- Status: ${session?.status}

Plannings Existentes: ${plannings?.length || 0}
Conteúdos Existentes: ${contents?.length || 0}

Agentes Disponíveis:
1. Planning Agent - Cria estratégias completas de marketing
2. Social Media Agent - Desenvolve conteúdo para redes sociais  
3. Newsletter Agent - Cria newsletters

Mensagem do usuário: "${message}"

Responda de forma consultiva, coletando informações necessárias ou orientando sobre próximos passos.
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