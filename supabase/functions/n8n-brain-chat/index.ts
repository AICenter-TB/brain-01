import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

// n8n production webhook URL for BRAIN-HÍBRIDO chat
const N8N_WEBHOOK_URL = 'https://bakery.app.n8n.cloud/webhook/dc4d57c8-c188-40e1-8883-5c66597fdb21';

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const { message, sessionId } = await req.json();

    if (!message) {
      return new Response(
        JSON.stringify({ error: 'Message is required' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    console.log('[n8n-brain-chat] Processing message:', message.substring(0, 100));

    // Call n8n workflow webhook
    const response = await fetch(N8N_WEBHOOK_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chatInput: message,
        sessionId: sessionId || crypto.randomUUID(),
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error('[n8n-brain-chat] Webhook error:', response.status, errorText.substring(0, 200));
      throw new Error(`n8n webhook returned ${response.status}`);
    }

    const data = await response.json();
    console.log('[n8n-brain-chat] Response received successfully');

    // Extract response from n8n output
    const responseText = data.response || data.output || data.text || JSON.stringify(data);

    return new Response(
      JSON.stringify({ response: responseText, success: true }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );

  } catch (error) {
    console.error('[n8n-brain-chat] Error:', error);
    
    return new Response(
      JSON.stringify({ error: String(error), success: false }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
