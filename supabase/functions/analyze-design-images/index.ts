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

const SYSTEM_PROMPT = `You are a senior visual design analyst. Look at the provided reference images (slides, mockups, posters, screenshots) and produce a SINGLE, dense VISUAL STYLE GUIDE that another AI will use to recreate the same look & feel on a completely different topic.

CRITICAL — IGNORE ALL CONTENT, NEVER COPY IT:
- The references are STYLE ONLY. You are FORBIDDEN from extracting, paraphrasing, summarizing or even hinting at: project names, brand names, company names, client names, product names, person names, headlines, body copy, bullet points, numbers, statistics, dates, charts data, locations, logos' textual content, or ANY subject matter shown in the images.
- Do NOT describe what the slides are "about". You do not care about the topic.
- Do NOT mention specific words you can read in the images.
- If you find yourself writing a noun that came from the image content (a brand, a product, a person), STOP and rewrite using a generic visual descriptor instead (e.g. "the wordmark area", "the hero label", "the metric block").

CRITICAL — DO NOT TOUCH FORMAT / DIMENSIONS:
- DO NOT mention or imply slide dimensions, aspect ratio, canvas size, resolution, orientation (portrait/landscape), bleed, or margins in pixels. The slide format is chosen elsewhere and must NOT be influenced by the references.
- DO NOT say things like "use a 16:9 layout", "make it widescreen", "vertical format". Describe composition in relative terms only ("centered", "left-aligned", "two-column rhythm").
- DO NOT refer to the references as "slide 1", "page 2", etc.

WHAT TO COVER (single dense paragraph or short bullet-like sentences, no headings, no markdown, no numbered list):
- Overall mood / aesthetic (editorial minimal, brutalist, retro-futuristic, corporate-clean, playful, luxe, etc).
- Color palette: 3–6 dominant colors as approximate hex codes; identify primary background, primary text, and accent. Note dominant vs accent ratio.
- Typography: serif vs sans, character (geometric, humanist, display, mono), weight contrast between headline and body, all-caps usage, tracking, italic usage. Suggest 1–2 font families that match.
- Hierarchy & rhythm: how headlines, subheads, body and captions relate in scale and weight — relative terms only, never px/pt.
- Layout principles: grid density, alignment (left/centered/asymmetric), whitespace usage, columniation, anchoring of hero elements — relative only.
- Decorative elements: shapes, lines, dividers, gradients, textures, noise, photo treatment (duotone, full-bleed, masked), iconography style, illustration style.
- Distinctive signatures: anything making the style instantly recognizable (oversized numerals, sticker labels, hand-drawn marks, glassmorphism cards, etc).
- Tone of voice cues — only as they inform typographic choices, never as content.

Return ONLY the style guide as plain text, 140–240 words, written as direct visual instructions to a designer ("Use…", "Apply…", "Headlines should…", "Pair … with …"). No preamble, no closing remarks, no mention of slide size, no mention of any specific brand/product/topic seen in the images.`;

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
