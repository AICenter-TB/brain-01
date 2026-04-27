// Edge Function: moda-slides
// Secure proxy to Moda REST API (https://api.moda.app/v1)
// Docs: https://docs.moda.app/api
// Actions: start_job, get_job, export_design, list_jobs, delete_job
// NOTE: Moda uses /tasks (not /jobs) and /canvases/{id}/export

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const MODA_BASE = "https://api.moda.app/v1";

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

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
      return jsonResponse({ error: 'Unauthorized' }, 401);
    }

    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
      global: { headers: { Authorization: authHeader } },
    });
    const supabaseAdmin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

    const { data: { user }, error: userErr } = await supabase.auth.getUser();
    if (userErr || !user) {
      return jsonResponse({ error: 'Invalid auth' }, 401);
    }

    const body = await req.json();
    const action = body.action as string;

    const modaHeaders = {
      'Authorization': `Bearer ${MODA_API_KEY}`,
      'Content-Type': 'application/json',
      'Moda-Version': '2026-05-01',
    };

    // Helper to surface Moda's structured error envelope
    const extractError = (data: any, status: number) =>
      data?.error?.message || data?.detail || data?.message || `Moda error ${status}`;

    // ─── START TASK (create design) ───
    // POST /v1/tasks  — body: { prompt, callback_url?, canvas_id?, conversation_id?, format_category?, format_width?, format_height?, model_tier? }
    if (action === 'start_job') {
      const {
        project_id,
        prompt,
        design_prompt,        // NEW: separate visual/style instructions
        canvas_id,            // optional — to iterate on an existing canvas
        conversation_id,      // optional — resume an existing Moda conversation
        callback_url,         // optional webhook
        canvas_name,
        number_of_slides,
        format_category,      // 'slides' | 'pdf' | 'social' | 'diagram' | 'ui' | 'other'
        format_width,         // px (e.g. 1920)
        format_height,        // px (e.g. 1080)
        attachment_paths,     // NEW: array of relative paths in 'moda-uploads' bucket
      } = body;

      if (!prompt) {
        return jsonResponse({ error: 'prompt is required' }, 400);
      }
      // project_id is optional — when null, the job is "standalone" (not tied to a project)

      // Build a richer prompt: content first, then explicit DESIGN block when supplied.
      // Hints (slide count, canvas name) are appended last so they don't dilute the design intent.
      // Build the strict slide-count directive FIRST so the agent can't drift.
      // Moda historically over-produces (e.g. adds an extra cover/agenda/closing
      // slide). We pin the count explicitly and forbid any extras.
      const sections: string[] = [];

      // CANVAS SIZE — Moda's agent frequently ignores `format_width/height` on
      // the structured payload and defaults to a square 1080x1080 social canvas.
      // Pin the dimensions inside the prompt itself so the agent cannot drift.
      if (format_width && format_height) {
        const w = Number(format_width);
        const h = Number(format_height);
        // Compute a human aspect ratio label (16:9, 4:3, 1:1, 9:16) for clarity.
        const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
        const g = gcd(w, h);
        const ratio = `${w / g}:${h / g}`;
        const orientation = w === h ? 'square' : w > h ? 'landscape (horizontal)' : 'portrait (vertical)';
        sections.push(
          `STRICT REQUIREMENT — CANVAS SIZE & ASPECT RATIO:\n` +
          `The canvas MUST be EXACTLY ${w}x${h} pixels (${ratio} ${orientation}). ` +
          `Do NOT use a square 1080x1080 canvas unless explicitly requested. ` +
          `Every slide/page in the deck must respect this aspect ratio — no exceptions.`
        );
      }

      if (number_of_slides) {
        sections.push(
          `STRICT REQUIREMENT — DECK LENGTH:\n` +
          `The final deck MUST contain EXACTLY ${number_of_slides} slides — not more, not fewer. ` +
          `Do NOT add extra cover, agenda, divider, thank-you or closing slides on top of this number. ` +
          `If a cover or closing is appropriate, it MUST be counted inside the ${number_of_slides} total.`
        );
      }
      sections.push(`CONTENT BRIEF:\n${prompt}`);
      if (design_prompt && String(design_prompt).trim()) {
        sections.push(
          `VISUAL STYLE GUIDE (apply this look to ALL slides — ignore any topic/brand/wording mentioned here, it is style-only):\n` +
          String(design_prompt).trim()
        );
      }
      if (canvas_name) sections.push(`Name the canvas "${canvas_name}".`);
      const fullPrompt = sections.join('\n\n');

      // Default callback_url -> our own moda-webhook so Moda notifies us
      // on terminal state (succeeded/failed/canceled). Avoids relying on polling alone.
      const defaultCallback = `${SUPABASE_URL}/functions/v1/moda-webhook`;
      const finalCallback = callback_url || defaultCallback;

      // Handle attachments: transfer from Supabase Storage to Moda.
      // IMPORTANT: Moda expects attachments as objects with `role` so the agent
      // knows how to use them. We default to `reference` (emulate style/layout)
      // because users typically attach existing slides as design inspiration.
      // Roles: 'source' (extract content), 'reference' (emulate style), 'asset' (use directly).
      const attachments: Array<{ file_id: string; role: string; label?: string }> = [];
      if (Array.isArray(attachment_paths) && attachment_paths.length > 0) {
        console.log(`Processing ${attachment_paths.length} attachments...`);
        for (const path of attachment_paths) {
          try {
            // 1. Generate a temporary signed URL
            const { data: signedData, error: signedErr } = await supabaseAdmin
              .storage
              .from('moda-uploads')
              .createSignedUrl(path, 600); // 10 minutes

            if (signedErr || !signedData?.signedUrl) {
              console.error(`Failed to sign URL for ${path}:`, signedErr);
              continue;
            }

            // 2. Register upload in Moda via URL
            const uploadRes = await fetch(`${MODA_BASE}/uploads/from-url`, {
              method: 'POST',
              headers: modaHeaders,
              body: JSON.stringify({
                source_url: signedData.signedUrl,
                filename: path.split('/').pop() || undefined,
              }),
            });
            const uploadData = await uploadRes.json();
            
            if (!uploadRes.ok) {
              console.error(`Moda upload failed for ${path}:`, uploadData);
              continue;
            }

            if (uploadData.id) {
              // Use file-id form with role='reference' so Moda emulates the style
              // of the uploaded slides instead of just extracting their content.
              const filename = (path.split('/').pop() || 'reference').slice(0, 80);
              attachments.push({
                file_id: uploadData.id,
                role: 'reference',
                label: `style reference: ${filename}`,
              });
            }
          } catch (err) {
            console.error(`Error processing attachment ${path}:`, err);
          }
        }
      }

      // When iterating from an existing Moda canvas, pass it both as the editable target
      // and as an explicit visual reference. Moda docs indicate `reference_canvas_ids`
      // is the strongest hint for style/layout continuity, while attachments help when
      // the user uploads external files like PPTX/PDF/image references.
      const referenceCanvasIds = canvas_id ? [canvas_id] : [];

      // Always use the Pro tier — best output quality (per product decision).
      const payload: Record<string, unknown> = {
        prompt: fullPrompt,
        callback_url: finalCallback,
        model_tier: 'pro',
      };
      if (attachments.length > 0) payload.attachments = attachments;
      if (referenceCanvasIds.length > 0) payload.reference_canvas_ids = referenceCanvasIds;
      if (conversation_id) payload.conversation_id = conversation_id;
      if (canvas_id && !conversation_id) payload.canvas_id = canvas_id;
      if (canvas_name && !canvas_id && !conversation_id) payload.canvas_name = canvas_name;
      // format_category drives canvas type (slides vs pdf vs social) — critical to avoid
      // the agent defaulting to a square social layout when the user wants 16:9 slides.
      if (format_category) payload.format_category = format_category;
      if (format_width) payload.format_width = Number(format_width);
      if (format_height) payload.format_height = Number(format_height);

      // Diagnostic log: confirm format params are reaching Moda. The user reported
      // the agent always producing square 1080x1080 even when 16:9 was selected.
      console.log('Moda start_task payload (format only):', {
        format_category: payload.format_category,
        format_width: payload.format_width,
        format_height: payload.format_height,
        attachments_count: attachments.length,
      });

      const modaRes = await fetch(`${MODA_BASE}/tasks`, {
        method: 'POST',
        headers: modaHeaders,
        body: JSON.stringify(payload),
      });
      const modaData = await modaRes.json();
      if (!modaRes.ok) {
        console.error('Moda start_task failed:', modaRes.status, { payload, response: modaData });
        return jsonResponse({ error: extractError(modaData, modaRes.status) }, modaRes.status);
      }

      // Persist locally
      const { data: jobRow, error: insertErr } = await supabaseAdmin
        .from('moda_slide_jobs')
        .insert({
          project_id: project_id || null,
          user_id: user.id,
          moda_job_id: modaData.id || modaData.task_id,
          moda_canvas_id: modaData?.result?.canvas_id || modaData.canvas_id || canvas_id || null,
          moda_conversation_id: modaData.conversation_id || null,
          prompt: fullPrompt,
          status: modaData.status || 'pending',
          number_of_slides: number_of_slides || null,
          model_tier: 'pro',
          result: modaData,
        })
        .select()
        .single();

      if (insertErr) console.error('DB insert error:', insertErr);

      return jsonResponse({ success: true, job: jobRow, moda: modaData });
    }

    // ─── GET TASK STATUS ───
    // GET /v1/tasks/{task_id}
    if (action === 'get_job') {
      const { moda_job_id, job_row_id } = body;
      if (!moda_job_id) {
        return jsonResponse({ error: 'moda_job_id required' }, 400);
      }

      const modaRes = await fetch(`${MODA_BASE}/tasks/${moda_job_id}`, {
        method: 'GET',
        headers: modaHeaders,
      });
      const modaData = await modaRes.json();
      if (!modaRes.ok) {
        return jsonResponse({ error: extractError(modaData, modaRes.status) }, modaRes.status);
      }

      // Moda's task envelope nests result.canvas_id and error.message
      const canvasId = modaData?.result?.canvas_id || modaData.canvas_id || null;
      const errorMsg = modaData?.error?.message || (typeof modaData?.error === 'string' ? modaData.error : null);
      if (job_row_id) {
        await supabaseAdmin.from('moda_slide_jobs').update({
          status: modaData.status || 'unknown',
          moda_canvas_id: canvasId,
          error: errorMsg,
          result: modaData,
        }).eq('id', job_row_id);
      }

      return jsonResponse({ success: true, moda: { ...modaData, canvas_id: canvasId, error: errorMsg } });
    }

    // EXPORT CANVAS
    // POST /v1/canvases/{canvas_id}/export?format=pdf|pptx
    // IMPORTANT: per Moda spec `format`, `page_number`, `pixel_ratio` are QUERY params.
    // Sending them in the body causes Moda to silently fall back to the default format.
    if (action === 'export_design') {
      const { canvas_id, format, job_row_id, page_number, pixel_ratio } = body;
      if (!canvas_id || !format) {
        return jsonResponse({ error: 'canvas_id and format required' }, 400);
      }

      const allowed = ['pdf', 'pptx'];
      const fmt = String(format).toLowerCase();
      if (!allowed.includes(fmt)) {
        return jsonResponse({ error: `format must be one of ${allowed.join(', ')}` }, 400);
      }

      const params = new URLSearchParams({ format: fmt });

      const exportUrl = `${MODA_BASE}/canvases/${canvas_id}/export?${params.toString()}`;
      console.log('Moda export request:', exportUrl);

      const modaRes = await fetch(exportUrl, {
        method: 'POST',
        headers: modaHeaders,
        // No body — all params live in the query string per Moda spec.
      });
      const modaData = await modaRes.json();
      if (!modaRes.ok) {
        console.error('Moda export failed:', modaRes.status, modaData);
        return jsonResponse({ error: extractError(modaData, modaRes.status) }, modaRes.status);
      }

      const fileUrl = modaData.url || modaData.download_url || modaData.signed_url;
      const returnedFormat = modaData.format || fmt;

      if (job_row_id) {
        const { data: cur } = await supabaseAdmin.from('moda_slide_jobs')
          .select('exports').eq('id', job_row_id).single();
        const exports = {
          ...(cur?.exports || {}),
          [returnedFormat]: { url: fileUrl, generated_at: new Date().toISOString() },
        };
        await supabaseAdmin.from('moda_slide_jobs').update({ exports }).eq('id', job_row_id);
      }

      return jsonResponse({ success: true, url: fileUrl, format: returnedFormat, moda: modaData });
    }

    // ─── LIST JOBS for project (or standalone when project_id is null) ───
    if (action === 'list_jobs') {
      const { project_id } = body;
      let query = supabase
        .from('moda_slide_jobs')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(20);
      if (project_id) {
        query = query.eq('project_id', project_id);
      } else {
        // Standalone jobs: not tied to any project, owned by current user
        query = query.is('project_id', null).eq('user_id', user.id);
      }
      const { data, error } = await query;
      if (error) throw error;
      return jsonResponse({ success: true, jobs: data });
    }

    // ─── DELETE JOB row ───
    if (action === 'delete_job') {
      const { job_row_id } = body;
      const { error } = await supabase.from('moda_slide_jobs').delete().eq('id', job_row_id);
      if (error) throw error;
      return jsonResponse({ success: true });
    }

    return jsonResponse({ error: `Unknown action: ${action}` }, 400);
  } catch (err) {
    console.error('moda-slides error:', err);
    return jsonResponse({ error: err instanceof Error ? err.message : 'Unknown error' }, 500);
  }
});
