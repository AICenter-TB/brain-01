// Edge Function: moda-webhook
// Public endpoint that receives task.* / export.* events from Moda
// Verifies HMAC-SHA256 signature with MODA_WEBHOOK_SECRET, then updates moda_slide_jobs.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-webhook-signature, x-webhook-timestamp',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

async function verifySignature(secret: string, timestamp: string, body: string, signatureHeader: string): Promise<boolean> {
  const received = signatureHeader.replace(/^v1=/, '');
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw', enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(`${timestamp}.${body}`));
  const expected = Array.from(new Uint8Array(sig)).map(b => b.toString(16).padStart(2, '0')).join('');
  if (expected.length !== received.length) return false;
  // constant-time compare
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ received.charCodeAt(i);
  return diff === 0;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders });
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405, headers: corsHeaders });

  try {
    const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
    const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const SIGNING_SECRET = Deno.env.get('MODA_WEBHOOK_SECRET');

    const rawBody = await req.text();
    const sigHeader = req.headers.get('x-webhook-signature') || '';
    const tsHeader = req.headers.get('x-webhook-timestamp') || '';

    // Signature verification (only if secret is configured)
    if (SIGNING_SECRET) {
      if (!sigHeader || !tsHeader) {
        console.warn('moda-webhook: missing signature/timestamp headers');
        return new Response(JSON.stringify({ error: 'Missing signature' }), { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }
      // Reject replays > 5min old
      const age = Math.abs(Date.now() / 1000 - Number(tsHeader));
      if (!Number.isFinite(age) || age > 300) {
        return new Response(JSON.stringify({ error: 'Stale timestamp' }), { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }
      const valid = await verifySignature(SIGNING_SECRET, tsHeader, rawBody, sigHeader);
      if (!valid) {
        console.warn('moda-webhook: invalid signature');
        return new Response(JSON.stringify({ error: 'Invalid signature' }), { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }
    } else {
      console.warn('moda-webhook: MODA_WEBHOOK_SECRET not configured — skipping verification');
    }

    const event = JSON.parse(rawBody);
    const eventType = event?.type as string | undefined;
    const task = event?.data || {};
    const taskId = task?.id;

    console.log('moda-webhook event:', eventType, 'task:', taskId);

    if (!taskId) {
      // Acknowledge anyway so Moda doesn't retry
      return new Response(JSON.stringify({ received: true, note: 'no task id' }), { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    const supabase = createClient(SUPABASE_URL, SERVICE_KEY);

    // Map task.* events to our local job row
    if (eventType?.startsWith('task.')) {
      const status = task.status || (eventType === 'task.succeeded' ? 'succeeded' : eventType === 'task.failed' ? 'failed' : 'canceled');
      const canvasId = task?.result?.canvas_id || null;
      const errorMsg = task?.error?.message || task?.error || null;

      const { error } = await supabase
        .from('moda_slide_jobs')
        .update({
          status,
          moda_canvas_id: canvasId,
          error: errorMsg,
          result: task,
        })
        .eq('moda_job_id', taskId);

      if (error) console.error('moda-webhook DB update error:', error);
    }

    // Always 2xx fast
    return new Response(JSON.stringify({ received: true }), { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
  } catch (err) {
    console.error('moda-webhook error:', err);
    // Return 200 to avoid retry storms on parse errors; log for debugging.
    return new Response(JSON.stringify({ received: true, error: String(err) }), { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
  }
});
