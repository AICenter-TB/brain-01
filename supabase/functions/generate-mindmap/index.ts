import "https://deno.land/x/xhr@0.1.0/mod.ts";
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.56.0';

const corsHeaders = {
  'Access-Control-Allow-Origin': 'https://brain.thebakery.com',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { projectId, customPrompt } = await req.json();

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const openaiKey = Deno.env.get('OPENAI_API_KEY')!;

    const supabase = createClient(supabaseUrl, supabaseKey);

    // 1. Buscar dados do projeto
    const { data: projectData, error: projectError } = await supabase
      .from('project_complete_view')
      .select('*')
      .eq('project_id', projectId)
      .single();

    if (projectError) throw projectError;

    // 2. Buscar dados vetorizados relevantes
    const { data: searchData } = await supabase.functions.invoke('semantic-search', {
      body: { 
        query: customPrompt || 'informações gerais do projeto',
        project_id: projectId,
        match_count: 5
      }
    });

    const vectorizedContext = searchData?.results
      ?.map((r: any) => r.content)
      .join('\n\n') || '';

    // 3. Preparar contexto resumido para IA (evitar exceder limite de tokens)
    const objectives = projectData.objectives?.slice(0, 5) || [];
    const scopeAreas = projectData.scope_areas?.slice(0, 5) || [];
    const stages = projectData.stages?.slice(0, 6) || [];
    const priorities = projectData.priorities?.slice(0, 5) || [];
    
    const projectContext = `
DADOS DO PROJETO:
Nome: ${projectData.project_name}
Descrição: ${projectData.description?.substring(0, 500) || 'Não informado'}
Cliente: ${projectData.client || 'Não informado'}
Tipo: ${projectData.project_type || 'Não informado'}

OBJETIVOS (primeiros 5):
${objectives.map((o: any) => `- ${o.objetivo}`).join('\n')}

ESCOPO (primeiras 5 áreas):
${scopeAreas.map((s: any) => `- ${s.area}`).join('\n')}

ETAPAS (primeiras 6):
${stages.map((e: any) => `- ${e.nome}: ${e.descricao?.substring(0, 100) || ''}`).join('\n')}

PRIORIDADES (primeiras 5):
${priorities.map((p: any) => `- ${p.prioridade}`).join('\n')}

CONTEXTO ADICIONAL:
${vectorizedContext.substring(0, 2000)}
`;

    const systemPrompt = `Você é um especialista em criar mapas mentais estruturados para projetos.

INSTRUÇÕES:
1. Crie um mapa mental em formato JSON seguindo a estrutura ReactFlow
2. Use EXATAMENTE este formato para nodes e edges
3. O nó central deve ser o nome do projeto
4. Crie 3-6 ramos principais ao redor do centro
5. Cada ramo principal pode ter 2-5 sub-ramos
6. Use cores variadas e atraentes
7. Mantenha os textos curtos e objetivos (máximo 40 caracteres)

${customPrompt ? `\n\nPROMPT DO USUÁRIO:\n${customPrompt}\n\nATENÇÃO: Personalize o mapa mental focando especificamente no que foi pedido acima.` : ''}

FORMATO DE SAÍDA (JSON válido):
{
  "nodes": [
    {
      "id": "center",
      "data": { "label": "Nome do Projeto" },
      "position": { "x": 500, "y": 300 },
      "style": {
        "background": "#EF6172",
        "color": "#fff",
        "padding": "16px 32px",
        "borderRadius": "12px",
        "fontSize": "18px",
        "fontWeight": "bold",
        "border": "3px solid #dc2626",
        "minWidth": "200px",
        "textAlign": "center"
      }
    }
  ],
  "edges": [
    {
      "id": "e-center-branch1",
      "source": "center",
      "target": "branch1",
      "animated": true,
      "style": { "stroke": "#6366f1", "strokeWidth": 2 }
    }
  ]
}

Retorne APENAS o JSON, sem texto adicional.`;

    // 4. Chamar OpenAI
    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${openaiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'gpt-4o-mini',
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: projectContext }
        ],
        temperature: 0.7,
        max_tokens: 4000,
      }),
    });

    const aiData = await response.json();
    console.log('OpenAI response:', JSON.stringify(aiData, null, 2));

    if (!response.ok) {
      throw new Error(`OpenAI API error: ${aiData.error?.message || 'Unknown error'}`);
    }

    let mindMapData;
    try {
      const content = aiData.choices[0].message.content;
      // Tentar extrair JSON se vier com markdown
      const jsonMatch = content.match(/```json\n?([\s\S]*?)\n?```/) || content.match(/\{[\s\S]*\}/);
      const jsonStr = jsonMatch ? (jsonMatch[1] || jsonMatch[0]) : content;
      mindMapData = JSON.parse(jsonStr);
    } catch (parseError) {
      console.error('Error parsing AI response:', parseError);
      throw new Error('Failed to parse AI response as JSON');
    }

    return new Response(JSON.stringify(mindMapData), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });

  } catch (error) {
    console.error('Error in generate-mindmap:', error);
    return new Response(JSON.stringify({ 
      error: error instanceof Error ? error.message : 'Unknown error' 
    }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});