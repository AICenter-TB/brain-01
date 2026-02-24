import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version',
};

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { projectContext, customPrompt, action, ideaIndex, ideas, customDesignCategory } = await req.json();
    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) throw new Error("LOVABLE_API_KEY is not configured");

    // ─── ACTION: suggest (gera 5 ideias de apresentação) ───
    if (action === 'suggest') {
      const systemPrompt = `Você é um designer de apresentações corporativas sênior.
Com base no contexto do projeto fornecido, sugira exatamente 5 ideias diferentes de apresentação.

REGRAS:
- Cada ideia deve ter: title (string curta e impactante), description (1-2 frases explicando o foco da apresentação), icon (um emoji representativo)
- As 5 ideias devem cobrir ângulos diferentes, por exemplo:
  1. Visão Executiva (resumo para diretoria)
  2. Status Operacional (andamento detalhado)
  3. Pitch de Projeto (venda da ideia)
  4. Retrospectiva (lições aprendidas e conquistas)
  5. Roadmap Futuro (próximos passos e visão)
- Adapte ao contexto real do projeto
- Responda APENAS com JSON válido: { "ideas": [...] }
- Todos os textos em Português do Brasil`;

      const response = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${LOVABLE_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: "google/gemini-3-flash-preview",
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: `Contexto do projeto:\n${projectContext}` },
          ],
        }),
      });

      if (!response.ok) {
        const t = await response.text();
        console.error("AI gateway error:", response.status, t);
        throw new Error(`AI gateway error: ${response.status}`);
      }

      const data = await response.json();
      const content = data.choices?.[0]?.message?.content || "";
      let parsed;
      try {
        const jsonMatch = content.match(/```json\s*([\s\S]*?)```/) || content.match(/\{[\s\S]*\}/);
        const jsonStr = jsonMatch ? (jsonMatch[1] || jsonMatch[0]) : content;
        parsed = JSON.parse(jsonStr.trim());
      } catch {
        console.error("Failed to parse ideas JSON:", content);
        throw new Error("Failed to parse AI response");
      }

      return new Response(JSON.stringify({ success: true, ideas: parsed.ideas || [] }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // ─── ACTION: generate (gera slides a partir de uma ideia escolhida ou prompt custom) ───
    const chosenIdea = ideas && ideaIndex !== undefined ? ideas[ideaIndex] : null;
    const contextInstruction = chosenIdea
      ? `O usuário escolheu a seguinte ideia de apresentação:\nTítulo: ${chosenIdea.title}\nDescrição: ${chosenIdea.description}\n\nGere os slides seguindo esse tema/ângulo.`
      : '';

    const customInstruction = customPrompt ? `Instrução adicional do usuário: ${customPrompt}` : '';

    const designCategory = chosenIdea?.design_category || customDesignCategory || 'neon_tech';
    
    const systemPrompt = `Você é um designer de apresentações corporativas sênior. 
Gere entre 5 e 7 slides profissionais sobre o projeto fornecido.

REGRAS:
- Cada slide deve ter: title (string), subtitle (string opcional), bullets (array de strings, max 5), notes (string opcional para notas do apresentador)
- Cada slide deve ter "image_position": "left", "right" ou "none" (alterne entre left/right nos slides com imagem)
- Slide 1: Capa com nome do projeto e contexto (sem imagem, image_position: "none")
- Último slide: próximos passos/encerramento (sem imagem, image_position: "none")
- Textos concisos e impactantes, estilo consultoria
- MÁXIMO 7 slides

IMAGENS (IMPORTANTE):
- Para 2 a 3 slides do meio, adicione "image_prompt" com uma descrição em INGLÊS para gerar uma imagem.
- Alterne image_position entre "left" e "right" nos slides com imagem.
- NÃO coloque imagem no slide de capa nem no de encerramento.
- O image_prompt deve descrever uma imagem profissional, limpa, com fundo SÓLIDO (NUNCA transparente). Use fundo ${designCategory === 'minimalist_mono' || designCategory === 'brutalist_bold' ? 'branco ou cinza claro' : designCategory === 'pastel_dream' ? 'rosa claro ou lavanda suave' : 'escuro (#1a1a2e ou similar)'}.
- IMPORTANTE: NUNCA peça "transparent background" ou "PNG with transparency". Sempre especifique uma cor de fundo sólida.
- Exemplos: "Isometric 3D data dashboard with charts, clean style, solid dark background #1a1a2e", "Abstract network nodes connected by glowing lines, minimal style, solid navy background"

- Responda APENAS com JSON válido no formato: { "slides": [...] }
- Todos os textos em Português do Brasil (exceto image_prompt que deve ser em inglês)`;

    const userContent = `Contexto do projeto:\n${projectContext}\n\n${contextInstruction}\n${customInstruction}`.trim();

    const response = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-3-flash-preview",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userContent },
        ],
      }),
    });

    if (!response.ok) {
      if (response.status === 429) {
        return new Response(JSON.stringify({ error: "Rate limit exceeded. Try again later." }), {
          status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      if (response.status === 402) {
        return new Response(JSON.stringify({ error: "Payment required. Add credits to continue." }), {
          status: 402, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const t = await response.text();
      console.error("AI gateway error:", response.status, t);
      throw new Error(`AI gateway error: ${response.status}`);
    }

    const data = await response.json();
    const content = data.choices?.[0]?.message?.content || "";

    let slidesData;
    try {
      const jsonMatch = content.match(/```json\s*([\s\S]*?)```/) || content.match(/\{[\s\S]*\}/);
      const jsonStr = jsonMatch ? (jsonMatch[1] || jsonMatch[0]) : content;
      slidesData = JSON.parse(jsonStr.trim());
    } catch {
      console.error("Failed to parse slides JSON:", content);
      throw new Error("Failed to parse AI response as JSON");
    }

    return new Response(JSON.stringify({ success: true, slides: slidesData.slides || [] }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("generate-slides error:", error);
    return new Response(JSON.stringify({ 
      error: error instanceof Error ? error.message : "Unknown error" 
    }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
