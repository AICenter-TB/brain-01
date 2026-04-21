// Edge Function: generate-standalone-slides
// Gera slides livres (sem projeto) usando Lovable AI Gateway e persiste em standalone_slides
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const SYSTEM_PROMPT = `You are a presentation designer. Generate a JSON array of slides based on the user prompt.
Each slide must follow this exact schema:
{ "title": string, "subtitle"?: string, "bullets"?: string[], "body"?: string, "layout": "cover"|"content"|"two-column"|"quote"|"closing" }
Return ONLY a valid JSON object: { "title": "Deck Title", "slides": [...] }. No markdown fences. Use 6-10 slides unless user specifies. Write in English.`;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders });

  try {
    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
    const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    if (!LOVABLE_API_KEY) throw new Error("LOVABLE_API_KEY not configured");

    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: { user }, error: userErr } = await supabase.auth.getUser();
    if (userErr || !user) {
      return new Response(JSON.stringify({ error: 'Invalid auth' }), {
        status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const body = await req.json();
    const action = body.action as string;
    const supabaseAdmin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

    // ─── GENERATE ───
    if (action === 'generate') {
      const { prompt, slide_id, custom_prompt } = body;
      if (!prompt?.trim()) {
        return new Response(JSON.stringify({ error: 'prompt required' }), {
          status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const userMessage = custom_prompt
        ? `${custom_prompt}\n\nUser request: ${prompt}`
        : prompt;

      const aiRes = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${LOVABLE_API_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: "google/gemini-2.5-flash",
          messages: [
            { role: 'system', content: SYSTEM_PROMPT },
            { role: 'user', content: userMessage },
          ],
          response_format: { type: 'json_object' },
        }),
      });

      if (!aiRes.ok) {
        const text = await aiRes.text();
        console.error('AI error:', aiRes.status, text);
        if (aiRes.status === 429) {
          return new Response(JSON.stringify({ error: 'Rate limit exceeded. Please try again shortly.' }), {
            status: 429, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          });
        }
        if (aiRes.status === 402) {
          return new Response(JSON.stringify({ error: 'AI credits depleted. Please add credits in Settings → Workspace → Usage.' }), {
            status: 402, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          });
        }
        throw new Error(`AI error ${aiRes.status}`);
      }

      const aiData = await aiRes.json();
      const content = aiData.choices?.[0]?.message?.content || '{}';
      let parsed: { title?: string; slides?: unknown[] } = {};
      try { parsed = JSON.parse(content); } catch { parsed = { title: 'Untitled', slides: [] }; }

      const title = parsed.title || 'Untitled Presentation';
      const slides = Array.isArray(parsed.slides) ? parsed.slides : [];

      let row;
      if (slide_id) {
        const { data, error } = await supabaseAdmin
          .from('standalone_slides')
          .update({ title, slides, prompt, custom_prompt: custom_prompt || null })
          .eq('id', slide_id).eq('user_id', user.id)
          .select().single();
        if (error) throw error;
        row = data;
      } else {
        const { data, error } = await supabaseAdmin
          .from('standalone_slides')
          .insert({ user_id: user.id, title, slides, prompt, custom_prompt: custom_prompt || null })
          .select().single();
        if (error) throw error;
        row = data;
      }

      return new Response(JSON.stringify({ success: true, slide: row }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // ─── LIST ───
    if (action === 'list') {
      const { data, error } = await supabaseAdmin
        .from('standalone_slides')
        .select('*').eq('user_id', user.id)
        .order('updated_at', { ascending: false }).limit(50);
      if (error) throw error;
      return new Response(JSON.stringify({ success: true, slides: data }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // ─── GET ───
    if (action === 'get') {
      const { slide_id } = body;
      const { data, error } = await supabaseAdmin
        .from('standalone_slides')
        .select('*').eq('id', slide_id).eq('user_id', user.id).single();
      if (error) throw error;
      return new Response(JSON.stringify({ success: true, slide: data }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // ─── DELETE ───
    if (action === 'delete') {
      const { slide_id } = body;
      const { error } = await supabaseAdmin
        .from('standalone_slides')
        .delete().eq('id', slide_id).eq('user_id', user.id);
      if (error) throw error;
      return new Response(JSON.stringify({ success: true }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // ─── RENAME ───
    if (action === 'rename') {
      const { slide_id, title } = body;
      const { data, error } = await supabaseAdmin
        .from('standalone_slides')
        .update({ title }).eq('id', slide_id).eq('user_id', user.id)
        .select().single();
      if (error) throw error;
      return new Response(JSON.stringify({ success: true, slide: data }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    return new Response(JSON.stringify({ error: `Unknown action: ${action}` }), {
      status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    console.error('generate-standalone-slides error:', err);
    return new Response(JSON.stringify({ error: err instanceof Error ? err.message : 'Unknown error' }), {
      status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
