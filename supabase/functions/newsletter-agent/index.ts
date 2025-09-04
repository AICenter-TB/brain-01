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
    const { planningId, sessionId, userId, newsletterType } = await req.json();
    console.log('Newsletter agent received:', { planningId, sessionId, newsletterType });

    // Obter o planning
    const { data: planning } = await supabase
      .from('marketing_plannings')
      .select('*')
      .eq('id', planningId)
      .single();

    if (!planning) {
      throw new Error('Planning não encontrado');
    }

    const newsletterPrompt = `
Você é o Newsletter Agent, especialista em criar newsletters engajantes e eficazes.

Baseado no seguinte planning de marketing:
"${planning.content.planning}"

Sua tarefa é criar uma newsletter completa do tipo: ${newsletterType || 'informativa'}

A newsletter deve incluir:
1. Assunto cativante (subject line)
2. Preheader text
3. Saudação personalizada
4. Introdução envolvente
5. Conteúdo principal estruturado em seções
6. Call-to-action principais
7. Links relevantes
8. Assinatura profissional
9. Footer com informações legais

Estruture o conteúdo de forma:
- Escaneável (títulos, subtítulos, bullet points)
- Visualmente atraente
- Mobile-friendly
- Focada na conversão
- Com tom apropriado ao público-alvo

Forneça também:
- Sugestões de segmentação de audiência
- Melhor dia/horário para envio
- Métricas para acompanhar
- Variações A/B para testar

Formato: HTML estruturado para email marketing.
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
            content: 'Você é um especialista em email marketing que cria newsletters de alta conversão.' 
          },
          { 
            role: 'user', 
            content: newsletterPrompt 
          }
        ],
        max_tokens: 2000,
        temperature: 0.7,
      }),
    });

    const data = await response.json();
    const newsletterContent = data.choices[0].message.content;

    // Salvar conteúdo no banco
    const { data: content, error } = await supabase
      .from('marketing_contents')
      .insert({
        session_id: sessionId,
        planning_id: planningId,
        type: 'newsletter',
        title: `Newsletter - ${new Date().toLocaleDateString()}`,
        content: {
          newsletter: newsletterContent,
          newsletter_type: newsletterType,
          generated_at: new Date().toISOString()
        },
        status: 'draft'
      })
      .select()
      .single();

    if (error) {
      throw new Error(`Database error: ${error.message}`);
    }

    // Salvar interação
    await supabase
      .from('agent_interactions')
      .insert({
        session_id: sessionId,
        agent_type: 'newsletter',
        message: {
          planning_id: planningId,
          newsletter_type: newsletterType,
          content_id: content.id,
          content_preview: newsletterContent.substring(0, 200) + '...'
        }
      });

    console.log('Newsletter content generated and saved successfully');

    return new Response(JSON.stringify({ 
      content: newsletterContent,
      contentId: content.id,
      type: newsletterType,
      status: 'completed',
      sessionId 
    }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });

  } catch (error) {
    console.error('Error in newsletter agent:', error);
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});