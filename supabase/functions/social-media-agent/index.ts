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
    const { planningId, platform, sessionId, userId } = await req.json();
    console.log('Social Media agent received:', { planningId, platform, sessionId });

    // Obter o planning
    const { data: planning } = await supabase
      .from('marketing_plannings')
      .select('*')
      .eq('id', planningId)
      .single();

    if (!planning) {
      throw new Error('Planning não encontrado');
    }

    const socialMediaPrompt = `
Você é o Social Media Agent, especialista em criar conteúdo para redes sociais.

Baseado no seguinte planning de marketing:
"${planning.content.planning}"

Sua tarefa é criar conteúdo específico para a plataforma: ${platform}

Para ${platform}, crie:
1. 5 posts diferentes com variações de abordagem
2. Hashtags relevantes para cada post
3. Melhor horário para publicação
4. Tipo de mídia sugerida (imagem, vídeo, carrossel)
5. Call-to-action apropriado
6. Tom de voz adequado à plataforma

Considere as especificidades da plataforma ${platform}:
- Limites de caracteres
- Formato preferido de conteúdo
- Comportamento da audiência
- Algoritmo da plataforma

Formate a resposta de forma organizada e prática.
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
            content: 'Você é um especialista em marketing de redes sociais que cria conteúdo engajador e estratégico.' 
          },
          { 
            role: 'user', 
            content: socialMediaPrompt 
          }
        ],
        max_tokens: 1500,
        temperature: 0.8,
      }),
    });

    const data = await response.json();
    const contentGenerated = data.choices[0].message.content;

    // Salvar conteúdo no banco
    const { data: content, error } = await supabase
      .from('marketing_contents')
      .insert({
        session_id: sessionId,
        planning_id: planningId,
        type: 'social_media',
        platform: platform,
        title: `Conteúdo ${platform} - ${new Date().toLocaleDateString()}`,
        content: {
          posts: contentGenerated,
          platform: platform,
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
        agent_type: 'social_media',
        message: {
          planning_id: planningId,
          platform: platform,
          content_id: content.id,
          content_preview: contentGenerated.substring(0, 200) + '...'
        }
      });

    console.log('Social media content generated and saved successfully');

    return new Response(JSON.stringify({ 
      content: contentGenerated,
      contentId: content.id,
      platform: platform,
      status: 'completed',
      sessionId 
    }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });

  } catch (error) {
    console.error('Error in social media agent:', error);
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});