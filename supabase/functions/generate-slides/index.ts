import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  'Access-Control-Allow-Origin': 'https://brain.thebakery.com',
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
    const systemPrompt = `You are a senior corporate presentation designer.
Based on the provided project context, suggest exactly 5 different presentation ideas.

RULES:
- Each idea must have: title (short impactful string), description (1-2 sentences explaining the presentation focus), icon (a representative emoji)
- The 5 ideas must cover different angles, for example:
  1. Executive Overview (summary for leadership)
  2. Operational Status (detailed progress)
  3. Project Pitch (selling the idea)
  4. Retrospective (lessons learned and achievements)
  5. Future Roadmap (next steps and vision)
- Adapt to the actual project context
- Respond ONLY with valid JSON: { "ideas": [...] }
- All texts must be in English`;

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
    
    // Detectar se o usuário pediu uma quantidade específica de slides
    const slideCountMatch = customPrompt?.match(/(\d+)\s*slides?/i);
    const requestedCount = slideCountMatch ? parseInt(slideCountMatch[1], 10) : null;
    const minSlides = requestedCount ? Math.max(1, requestedCount) : 5;
    const maxSlides = requestedCount ? Math.max(1, requestedCount) : 7;

    const systemPrompt = `You are a senior corporate presentation designer. 
Generate exactly ${minSlides === maxSlides ? minSlides : `between ${minSlides} and ${maxSlides}`} professional slide(s) about the provided project.

RULES:
- Each slide must have: title (string), subtitle (optional string), bullets (array of strings, max 5), notes (optional string for speaker notes)
- Each slide must have "image_position": "left", "right" or "none" (alternate between left/right on slides with images)
${minSlides >= 3 ? '- Slide 1: Cover with project name and context (no image, image_position: "none")\n- Last slide: next steps/closing (no image, image_position: "none")' : '- For short presentations (1-2 slides), focus on the most relevant content without a separate cover'}
- Concise and impactful text, consulting style
- GENERATE EXACTLY ${minSlides === maxSlides ? minSlides : `between ${minSlides} and ${maxSlides}`} slide(s). DO NOT generate more than requested.

IMAGES (IMPORTANT):
${minSlides <= 2 ? '- For short presentations, add "image_prompt" to at most 1 slide if it makes sense.' : '- For 2 to 3 middle slides, add "image_prompt" with a description in ENGLISH to generate an image.'}
- Alternate image_position between "left" and "right" on slides with images.
- DO NOT place an image on the cover slide or the closing slide (when applicable).
- The image_prompt must describe a professional, clean image with a SOLID background (NEVER transparent). Use ${designCategory === 'minimalist_mono' || designCategory === 'brutalist_bold' ? 'white or light gray' : designCategory === 'pastel_dream' ? 'light pink or soft lavender' : 'dark (#1a1a2e or similar)'} background.
- IMPORTANT: NEVER request "transparent background" or "PNG with transparency". Always specify a solid background color.
- Examples: "Isometric 3D data dashboard with charts, clean style, solid dark background #1a1a2e", "Abstract network nodes connected by glowing lines, minimal style, solid navy background"

- Respond ONLY with valid JSON in the format: { "slides": [...] }
- All texts must be in English (including image_prompt)`;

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
