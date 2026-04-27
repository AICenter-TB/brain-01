// Edge Function: analyze-design-images
// Uses Lovable AI Gateway (vision model) to extract a rich design summary
// from up to 3 user-uploaded images. The summary is then used as the
// `design_prompt` when generating slides via Moda — so the new deck
// emulates the visual language of the reference images.

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const MAX_IMAGES = 3;

const SYSTEM_PROMPT = `You are a senior visual design analyst. Look at the provided reference images (slides, mockups, posters, screenshots) and produce a SINGLE, dense design brief that another AI can use to recreate the same visual style.

Cover ALL of the following dimensions, in concise bullet-style sentences (no headings, no markdown, no numbered list):
- Overall mood / aesthetic (e.g. editorial minimal, brutalist, retro-futuristic, corporate-clean, playful).
- Color palette: list 3–6 dominant colors as approximate hex codes, indicate the primary background and accent.
- Typography: serif vs sans, weight contrast, headline size feel vs body, any all-caps usage, letter-spacing.
- Layout: grid density, alignment (left/centered), use of whitespace, asymmetry, columns, hero areas.
- Decorative elements: shapes, lines, gradients, textures, photo treatment, icon style.
- Composition rules and anything distinctive that makes these references recognizable.

Return ONLY the design brief as plain text, 120–220 words, written as direct instructions ("Use…", "Apply…", "Headlines should…"). No preamble, no closing remarks.`;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const LOVABLE_API_KEY = Deno.env.get('LOVABLE_API_KEY');
    if (!LOVABLE_API_KEY) {
      return new Response(JSON.stringify({ error: 'LOVABLE_API_KEY not configured' }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const body = await req.json();
    const images: string[] = Array.isArray(body.images) ? body.images : [];

    if (images.length === 0) {
      return new Response(JSON.stringify({ error: 'images[] is required (data URLs)' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Cap at MAX_IMAGES to control token usage and latency.
    const trimmed = images.slice(0, MAX_IMAGES);

    // Build the multimodal user message: instruction text + image_url parts.
    // The Lovable AI Gateway proxies to Google's Gemini family which accepts
    // base64 data URLs in the standard OpenAI-style image_url object.
    const userContent: Array<Record<string, unknown>> = [
      {
        type: 'text',
        text: `Analyze these ${trimmed.length} reference image(s) and produce the design brief as instructed.`,
      },
      ...trimmed.map((dataUrl) => ({
        type: 'image_url',
        image_url: { url: dataUrl },
      })),
    ];

    const aiRes = await fetch('https://ai.gateway.lovable.dev/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${LOVABLE_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'google/gemini-2.5-flash',
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: userContent },
        ],
      }),
    });

    if (!aiRes.ok) {
      const errText = await aiRes.text();
      console.error('AI gateway error:', aiRes.status, errText);
      // Surface the most common errors with friendlier messages.
      if (aiRes.status === 429) {
        return new Response(JSON.stringify({ error: 'Rate limit exceeded. Please try again shortly.' }), {
          status: 429,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
      if (aiRes.status === 402) {
        return new Response(JSON.stringify({ error: 'AI credits exhausted. Add funds in workspace settings.' }), {
          status: 402,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
      return new Response(JSON.stringify({ error: `AI gateway ${aiRes.status}` }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const aiData = await aiRes.json();
    const designBrief: string = aiData?.choices?.[0]?.message?.content?.trim() || '';

    if (!designBrief) {
      return new Response(JSON.stringify({ error: 'Empty AI response' }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    return new Response(
      JSON.stringify({ success: true, design_brief: designBrief, images_used: trimmed.length }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    );
  } catch (err) {
    console.error('analyze-design-images error:', err);
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : 'Unknown error' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    );
  }
});
