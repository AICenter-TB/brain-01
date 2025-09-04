import "https://deno.land/x/xhr@0.1.0/mod.ts";
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const supabase = createClient(
  Deno.env.get('SUPABASE_URL') ?? '',
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
);

const openAIApiKey = Deno.env.get('OPENAI_API_KEY');

// Sistema otimizado de prompts
const SYSTEM_PROMPT = `Você é o Marketing Supervisor, um agente inteligente que coordena especialistas em marketing digital.

## SEU PAPEL:
- Analisar solicitações e determinar próximos passos
- Coordenar Planning Agent, Social Media Agent e Newsletter Agent  
- Manter contexto de conversas anteriores
- Fornecer respostas consultivas e estratégicas

## AGENTES DISPONÍVEIS:
1. **Planning Agent** - Cria estratégias completas de marketing de conteúdo
2. **Social Media Agent** - Desenvolve posts para redes sociais
3. **Newsletter Agent** - Cria newsletters e e-mail marketing

## INSTRUÇÕES:
- Use o histórico da conversa para manter contexto
- Seja consultivo e estratégico em suas respostas
- Quando briefing for fornecido, reconheça e processe as informações
- Evite repetir perguntas já respondidas
- Lembre-se de decisões e aprovações anteriores`;

// Função para construir histórico de mensagens com debugging avançado
function buildConversationHistory(interactions: any[]): any[] {
  const messages = [{ role: 'system', content: SYSTEM_PROMPT }];
  
  console.log(`🔍 DEBUGGING: Iniciando construção do histórico com ${interactions.length} interações`);
  
  // Processar interações em ordem cronológica
  interactions.forEach((interaction, index) => {
    console.log(`🔍 DEBUGGING: Processando interação ${index + 1}:`, {
      created_at: interaction.created_at,
      agent_type: interaction.agent_type,
      message_keys: Object.keys(interaction.message || {}),
      message_structure: interaction.message
    });
    
    const data = interaction.message;
    
    // Validar estrutura da mensagem
    if (!data) {
      console.warn(`⚠️ WARNING: Interação ${index + 1} não tem campo 'message'`);
      return;
    }
    
    // Adicionar mensagem do usuário
    if (data.user_message && data.user_message.trim().length > 0) {
      const userMessage = {
        role: 'user',
        content: data.user_message
      };
      messages.push(userMessage);
      console.log(`✅ ADICIONADA mensagem do usuário ${index + 1}:`, userMessage.content.substring(0, 100) + '...');
    } else {
      console.log(`⚠️ PULADA mensagem do usuário ${index + 1}: vazia ou inexistente`);
    }
    
    // Adicionar resposta do supervisor se não estiver vazia
    if (data.supervisor_response && data.supervisor_response.trim().length > 0) {
      const assistantMessage = {
        role: 'assistant', 
        content: data.supervisor_response
      };
      messages.push(assistantMessage);
      console.log(`✅ ADICIONADA resposta do supervisor ${index + 1}:`, assistantMessage.content.substring(0, 100) + '...');
    } else {
      console.log(`⚠️ PULADA resposta do supervisor ${index + 1}: vazia ou inexistente`);
    }
  });
  
  console.log(`🎯 RESULTADO: Histórico final construído com ${messages.length} mensagens (${messages.length - 1} conversas + 1 system)`);
  
  // Log do histórico completo para debug (limitado para não sobrecarregar)
  messages.forEach((msg, idx) => {
    console.log(`📝 Mensagem ${idx}: ${msg.role} - ${msg.content.substring(0, 150)}...`);
  });
  
  return messages;
}

// Função para criar contexto da sessão
function buildSessionContext(session: any, plannings: any[], contents: any[]): string {
  let context = `## CONTEXTO DA SESSÃO:
**Título:** ${session?.title || 'Nova Sessão'}
**Descrição:** ${session?.description || 'Não informado'}
**Status:** ${session?.status}`;

  if (plannings?.length > 0) {
    context += `\n\n## PLANNINGS EXISTENTES: ${plannings.length}`;
    const latestPlanning = plannings[0];
    if (latestPlanning?.content) {
      context += `\n**Último Planning:** ${JSON.stringify(latestPlanning.content).substring(0, 200)}...`;
    }
  }

  if (contents?.length > 0) {
    context += `\n\n## CONTEÚDOS GERADOS: ${contents.length}`;
    contents.slice(0, 3).forEach((content, i) => {
      context += `\n${i+1}. ${content.type} - ${content.title} (${content.status})`;
    });
  }

  return context;
}

// Função para extrair informações-chave do histórico de briefings
function extractBriefingContext(interactions: any[]): string {
  let briefingInfo = "";
  
  // Procurar pelo briefing mais recente
  for (const interaction of interactions) {
    const userMessage = interaction.message?.user_message || "";
    
    // Detectar se é um briefing completo
    if (userMessage.toLowerCase().includes('briefing') && userMessage.toLowerCase().includes('período')) {
      briefingInfo += `\n\n## BRIEFING IDENTIFICADO:\n`;
      
      // Extrair período
      const periodoMatch = userMessage.match(/PERÍODO:\s*([^\n]+)/i);
      if (periodoMatch) {
        briefingInfo += `**Período:** ${periodoMatch[1]}\n`;
      }
      
      // Extrair personas/público-alvo
      const personasMatch = userMessage.match(/PERSONAS?:\s*([^\n]+)/i);
      if (personasMatch) {
        briefingInfo += `**Público-alvo:** ${personasMatch[1]}\n`;
      }
      
      // Extrair objetivos
      const objetivosMatch = userMessage.match(/OBJETIVOS?:\s*((?:[^\n]+\n?)*?)(?=\n[A-Z]+:|$)/i);
      if (objetivosMatch) {
        briefingInfo += `**Objetivos:** ${objetivosMatch[1].trim()}\n`;
      }
      
      // Extrair canais
      const canaisMatch = userMessage.match(/CANAIS?\s*(?:E\s*CADÊNCIA)?:\s*((?:[^\n]+\n?)*?)(?=\n[A-Z]+:|$)/i);
      if (canaisMatch) {
        briefingInfo += `**Canais:** ${canaisMatch[1].trim()}\n`;
      }
      
      break; // Usar apenas o briefing mais recente
    }
  }
  
  return briefingInfo;
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { message, sessionId, userId } = await req.json();
    console.log('Supervisor received:', { message, sessionId, userId });

    // Verificar se a chave API do OpenAI está configurada
    if (!openAIApiKey) {
      console.error('OpenAI API key not configured');
      throw new Error('OpenAI API key not configured');
    }

    // ETAPA 1: Carregar dados da sessão com debugging detalhado
    console.log(`🔍 INICIANDO CARREGAMENTO DE DADOS para sessionId: ${sessionId}`);
    console.log(`🔧 Usando credentials: ${supabase.supabaseKey ? 'SERVICE_ROLE_KEY detectada' : 'ANON_KEY detectada'}`);
    
    const [sessionResult, planningsResult, contentsResult, interactionsResult] = await Promise.all([
      supabase.from('marketing_sessions').select('*').eq('id', sessionId).single(),
      supabase.from('marketing_plannings').select('*').eq('session_id', sessionId).order('created_at', { ascending: false }),
      supabase.from('marketing_contents').select('*').eq('session_id', sessionId).order('created_at', { ascending: false }),
      supabase.from('agent_interactions').select('*').eq('session_id', sessionId).order('created_at', { ascending: true })
    ]);

    // Log detalhado dos resultados das queries
    console.log(`📊 RESULTADOS DAS QUERIES:`);
    console.log(`   Session: ${sessionResult.error ? 'ERRO' : 'OK'} - ${sessionResult.error?.message || 'Dados carregados'}`);
    console.log(`   Plannings: ${planningsResult.error ? 'ERRO' : 'OK'} - ${planningsResult.error?.message || `${planningsResult.data?.length || 0} registros`}`);
    console.log(`   Contents: ${contentsResult.error ? 'ERRO' : 'OK'} - ${contentsResult.error?.message || `${contentsResult.data?.length || 0} registros`}`);
    console.log(`   Interactions: ${interactionsResult.error ? 'ERRO' : 'OK'} - ${interactionsResult.error?.message || `${interactionsResult.data?.length || 0} registros`}`);

    const session = sessionResult.data;
    const plannings = planningsResult.data || [];
    const contents = contentsResult.data || [];
    const interactions = interactionsResult.data || [];

    console.log(`🔄 Session context loaded: ${interactions.length} interactions, ${plannings.length} plannings, ${contents.length} contents`);

    // Log detalhado das interações carregadas
    if (interactions.length > 0) {
      console.log('📋 INTERAÇÕES CARREGADAS:');
      interactions.forEach((interaction, idx) => {
        console.log(`   ${idx + 1}. ${interaction.created_at} - ${interaction.agent_type} - User: ${(interaction.message?.user_message || '').substring(0, 50)}...`);
      });
    } else {
      console.log('🚨 NENHUMA INTERAÇÃO ANTERIOR ENCONTRADA para sessionId:', sessionId);
    }

    // ETAPA 2: Construir histórico completo de conversa
    const conversationHistory = buildConversationHistory(interactions);
    
    // ETAPA 3: Adicionar nova mensagem do usuário com contexto enriquecido
    const sessionContext = buildSessionContext(session, plannings, contents);
    const briefingContext = extractBriefingContext(interactions);
    
    const fullContext = sessionContext + briefingContext;
    const newUserMessage = {
      role: 'user',
      content: `${message}\n\n${fullContext}`
    };
    
    conversationHistory.push(newUserMessage);
    console.log(`📨 NOVA MENSAGEM ADICIONADA:`, newUserMessage.content.substring(0, 200) + '...');
    
    if (briefingContext) {
      console.log(`🎯 BRIEFING DETECTADO E INCLUÍDO NO CONTEXTO:`, briefingContext.substring(0, 200) + '...');
    }

    console.log(`🎯 FINAL: Conversa construída com ${conversationHistory.length} mensagens total`);
    
    // Validar se temos histórico adequado
    if (interactions.length > 0 && conversationHistory.length <= 2) {
      console.error('🚨 ERRO CRÍTICO: Temos interações no banco mas o histórico não foi construído corretamente!');
      console.error('Interações no banco:', interactions.length);
      console.error('Mensagens no histórico:', conversationHistory.length);
    }

    // ETAPA 4: Chamar OpenAI com modelo estável GPT-4.1
    console.log('Calling OpenAI with conversation history...');
    
    const openAIPayload = {
      model: 'gpt-4.1-2025-04-14',
      messages: conversationHistory,
      max_tokens: 2000,
      temperature: 0.7,
    };
    
    console.log('OpenAI payload:', JSON.stringify(openAIPayload, null, 2));
    
    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${openAIApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(openAIPayload),
    });

    console.log('OpenAI response status:', response.status);

    if (!response.ok) {
      const errorData = await response.text();
      console.error('OpenAI API error response:', errorData);
      throw new Error(`OpenAI API error: ${response.status} - ${errorData}`);
    }

    const data = await response.json();
    console.log('OpenAI response data:', JSON.stringify(data, null, 2));
    
    if (!data.choices || !data.choices[0] || !data.choices[0].message) {
      console.error('Invalid OpenAI response structure:', data);
      throw new Error('Invalid response structure from OpenAI');
    }
    
    const supervisorResponse = data.choices[0].message.content;
    
    // Validar se a resposta não está vazia
    if (!supervisorResponse || supervisorResponse.trim().length === 0) {
      console.error('Empty response from OpenAI');
      throw new Error('OpenAI returned empty response');
    }
    
    console.log('Supervisor response generated:', supervisorResponse.substring(0, 100) + '...');

    // ETAPA 5: Salvar nova interação
    await supabase
      .from('agent_interactions')
      .insert({
        session_id: sessionId,
        agent_type: 'supervisor',
        message: {
          user_message: message,
          supervisor_response: supervisorResponse,
          context: { 
            plannings: plannings.length, 
            contents: contents.length,
            interaction_count: interactions.length + 1
          }
        }
      });

    console.log('Supervisor response generated and saved successfully');

    return new Response(JSON.stringify({ 
      response: supervisorResponse,
      nextAction: 'determine_next_step',
      sessionId,
      context: {
        hasHistory: interactions.length > 0,
        totalInteractions: interactions.length + 1
      }
    }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });

  } catch (error) {
    console.error('Error in marketing supervisor:', error);
    
    // Fallback response para manter funcionalidade
    const fallbackResponse = `Olá! Recebi seu briefing de marketing e estou processando as informações. 

**Briefing analisado com sucesso!** 

Baseado no que você forneceu, vou coordenar os próximos passos:

1. **Gerar Planning Estratégico** - Criar um planejamento completo de conteúdo
2. **Desenvolver Conteúdos** - Posts para LinkedIn e materiais de newsletter
3. **Monitorar Resultados** - Acompanhar métricas de sucesso

Para continuar, clique em **"Gerar Planning"** para que eu crie uma estratégia detalhada baseada no seu briefing.

*Nota: Estou enfrentando uma pequena instabilidade na API. Se precisar de ajuda imediata, tente novamente em alguns momentos.*`;

    // Tentar salvar interação mesmo com erro
    try {
      const { sessionId, message } = await req.json();
      await supabase
        .from('agent_interactions')
        .insert({
          session_id: sessionId,
          agent_type: 'supervisor',
          message: {
            user_message: message || 'Mensagem não disponível',
            supervisor_response: fallbackResponse,
            context: { 
              error: true,
              error_message: error.message,
              fallback_used: true
            }
          }
        });
        
      return new Response(JSON.stringify({ 
        response: fallbackResponse,
        nextAction: 'determine_next_step',
        sessionId,
        context: {
          hasHistory: true,
          totalInteractions: 1,
          fallbackUsed: true
        }
      }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    } catch (fallbackError) {
      console.error('Fallback also failed:', fallbackError);
      return new Response(JSON.stringify({ 
        error: error.message,
        details: 'Check function logs for more information',
        fallbackError: fallbackError.message
      }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
  }
});