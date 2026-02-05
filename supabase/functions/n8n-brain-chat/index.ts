import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

// n8n webhook URL for chat trigger
const N8N_WEBHOOK_URL = 'https://bakery.app.n8n.cloud/webhook/dc4d57c8-c188-40e1-8883-5c66597fdb21/chat';

serve(async (req) => {
  // Handle CORS preflight
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const { message, workflowId } = await req.json();

    if (!message) {
      return new Response(
        JSON.stringify({ error: 'Message is required' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    console.log(`[n8n-brain-chat] Sending message to workflow ${workflowId}: ${message.substring(0, 100)}...`);

    // Call n8n chat webhook
    const response = await fetch(N8N_WEBHOOK_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        chatInput: message,
        sessionId: crypto.randomUUID(), // Session for memory
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error(`[n8n-brain-chat] n8n error: ${response.status} - ${errorText}`);
      throw new Error(`n8n workflow error: ${response.status}`);
    }

    const data = await response.json();
    console.log('[n8n-brain-chat] Response received:', JSON.stringify(data).substring(0, 200));

    // Extract response from n8n output
    // The workflow returns { response: "..." } from the Format Response node
    const responseText = data.response || data.output || data.text || JSON.stringify(data);

    return new Response(
      JSON.stringify({ 
        response: responseText,
        success: true 
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );

  } catch (error: any) {
    console.error('[n8n-brain-chat] Error:', error.message);
    
    return new Response(
      JSON.stringify({ 
        error: error.message || 'Unknown error',
        success: false 
      }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
