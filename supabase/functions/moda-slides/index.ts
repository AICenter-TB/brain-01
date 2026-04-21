// Edge Function: moda-slides
// Proxy seguro para a Moda Design API (https://api.moda.app/v1)
// Ações: start_job, get_job, export_design, list_jobs, delete_job

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const MODA_BASE = "https://api.moda.app/v1";

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const MODA_API_KEY = Deno.env.get("MODA_API_KEY");
    const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
    const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    if (!MODA_API_KEY) throw new Error("MODA_API_KEY is not configured");

    // Auth: validate user via JWT
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
      global: { headers: { Authorization: authHeader } },
    });
    const supabaseAdmin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

    const { data: { user }, error: userErr } = await supabase.auth.getUser();
    if (userErr || !user) {
      return new Response(JSON.stringify({ error: 'Invalid auth' }), {
        status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const body = await req.json();
    const action = body.action as string;

    const modaHeaders = {
      'Authorization': `Bearer ${MODA_API_KEY}`,
      'Content-Type': 'application/json',
    };

    // ─── START JOB ───
    if (action === 'start_job') {
      const { project_id, prompt, conversation_id, canvas_id, number_of_slides, model_tier } = body;
      // project_id is optional for standalone (free) slides
      if (!prompt) {
        return new Response(JSON.stringify({ error: 'prompt is required' }), {
          status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const payload: Record<string, unknown> = { prompt };
      if (conversation_id) payload.conversation_id = conversation_id;
      if (canvas_id) payload.canvas_id = canvas_id;
      else payload.format = { type: 'slides' };
      if (number_of_slides) payload.number_of_slides = number_of_slides;
      if (model_tier) payload.model_tier = model_tier;
      const defaultName = project_id
        ? `Brain Slides - ${new Date().toISOString().slice(0, 10)}`
        : `Free Slides - ${new Date().toISOString().slice(0, 10)}`;
      payload.canvas_name = body.canvas_name || defaultName;

      const modaRes = await fetch(`${MODA_BASE}/jobs`, {
        method: 'POST', headers: modaHeaders, body: JSON.stringify(payload),
      });
      const modaData = await modaRes.json();
      if (!modaRes.ok) {
        console.error('Moda start_job failed:', modaRes.status, modaData);
        return new Response(JSON.stringify({ error: modaData?.detail || modaData?.message || `Moda error ${modaRes.status}` }), {
          status: modaRes.status, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      // Persist (project_id may be null for standalone)
      const { data: jobRow, error: insertErr } = await supabaseAdmin
        .from('moda_slide_jobs')
        .insert({
          project_id: project_id || null,
          user_id: user.id,
          moda_job_id: modaData.job_id || modaData.id,
          moda_canvas_id: modaData.canvas_id || canvas_id || null,
          moda_conversation_id: modaData.conversation_id || conversation_id || null,
          prompt,
          status: modaData.status || 'pending',
          number_of_slides: number_of_slides || null,
          model_tier: model_tier || null,
          result: modaData,
        })
        .select()
        .single();

      if (insertErr) console.error('DB insert error:', insertErr);

      return new Response(JSON.stringify({ success: true, job: jobRow, moda: modaData }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // ─── GET JOB STATUS ───
    if (action === 'get_job') {
      const { moda_job_id, job_row_id } = body;
      if (!moda_job_id) {
        return new Response(JSON.stringify({ error: 'moda_job_id required' }), {
          status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const modaRes = await fetch(`${MODA_BASE}/jobs/${moda_job_id}`, {
        method: 'GET', headers: modaHeaders,
      });
      const modaData = await modaRes.json();
      if (!modaRes.ok) {
        return new Response(JSON.stringify({ error: modaData?.detail || `Moda error ${modaRes.status}` }), {
          status: modaRes.status, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      // Sync local row
      if (job_row_id) {
        await supabaseAdmin.from('moda_slide_jobs').update({
          status: modaData.status || 'unknown',
          moda_canvas_id: modaData.canvas_id || null,
          moda_conversation_id: modaData.conversation_id || null,
          error: modaData.error || null,
          result: modaData,
        }).eq('id', job_row_id);
      }

      return new Response(JSON.stringify({ success: true, moda: modaData }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // ─── EXPORT DESIGN ───
    if (action === 'export_design') {
      const { canvas_id, format, job_row_id } = body;
      if (!canvas_id || !format) {
        return new Response(JSON.stringify({ error: 'canvas_id and format required' }), {
          status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const url = new URL(`${MODA_BASE}/designs/${canvas_id}/export`);
      url.searchParams.set('format', format);

      const modaRes = await fetch(url.toString(), { method: 'POST', headers: modaHeaders });
      const modaData = await modaRes.json();
      if (!modaRes.ok) {
        return new Response(JSON.stringify({ error: modaData?.detail || `Moda error ${modaRes.status}` }), {
          status: modaRes.status, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      // Update exports map
      if (job_row_id) {
        const { data: cur } = await supabaseAdmin.from('moda_slide_jobs')
          .select('exports').eq('id', job_row_id).single();
        const exports = { ...(cur?.exports || {}), [format]: { url: modaData.url, generated_at: new Date().toISOString() } };
        await supabaseAdmin.from('moda_slide_jobs').update({ exports }).eq('id', job_row_id);
      }

      return new Response(JSON.stringify({ success: true, url: modaData.url, format }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // ─── LIST JOBS (for project OR standalone for current user) ───
    if (action === 'list_jobs') {
      const { project_id } = body;
      let query = supabase
        .from('moda_slide_jobs')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(50);

      if (project_id) {
        query = query.eq('project_id', project_id);
      } else {
        // Standalone: only current user's free slides
        query = query.is('project_id', null).eq('user_id', user.id);
      }

      const { data, error } = await query;
      if (error) throw error;
      return new Response(JSON.stringify({ success: true, jobs: data }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // ─── DELETE JOB row ───
    if (action === 'delete_job') {
      const { job_row_id } = body;
      const { error } = await supabase.from('moda_slide_jobs').delete().eq('id', job_row_id);
      if (error) throw error;
      return new Response(JSON.stringify({ success: true }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    return new Response(JSON.stringify({ error: `Unknown action: ${action}` }), {
      status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    console.error('moda-slides error:', err);
    return new Response(JSON.stringify({ error: err instanceof Error ? err.message : 'Unknown error' }), {
      status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
