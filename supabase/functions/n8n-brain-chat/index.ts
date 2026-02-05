import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

// n8n API configuration
const N8N_BASE_URL = 'https://thebakery.app.n8n.cloud';
const WORKFLOW_ID = 'OMMJx_razWcCfPcO2RvD0';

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

    const n8nApiKey = Deno.env.get('N8N_API_KEY');
    if (!n8nApiKey) {
      throw new Error('N8N_API_KEY not configured');
    }

    console.log('[n8n-brain-chat] Processing message:', message.substring(0, 100));

    // Execute workflow via n8n API
    const executeUrl = `${N8N_BASE_URL}/api/v1/workflows/${WORKFLOW_ID}/run`;

    const response = await fetch(executeUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-N8N-API-KEY': n8nApiKey,
      },
      body: JSON.stringify({
        runData: {
          startNodes: ['When chat message received'],
          pinData: {
            'When chat message received': [{
              json: {
                chatInput: message,
                sessionId: sessionId || crypto.randomUUID(),
                action: 'sendMessage',
              }
            }]
          }
        }
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error('[n8n-brain-chat] API error:', response.status, errorText.substring(0, 500));
      throw new Error(`n8n API returned ${response.status}`);
    }

    const data = await response.json();
    console.log('[n8n-brain-chat] Execution response received');

    // Extract response from execution result
    let responseText = 'Não foi possível processar a mensagem.';
    
    if (data.data?.resultData?.runData) {
      const runData = data.data.resultData.runData;
      // Look for Format Response node output
      if (runData['Format Response']?.[0]?.data?.main?.[0]?.[0]?.json?.response) {
        responseText = runData['Format Response'][0].data.main[0][0].json.response;
      } else if (runData['AI Agent']?.[0]?.data?.main?.[0]?.[0]?.json?.output) {
        responseText = runData['AI Agent'][0].data.main[0][0].json.output;
      }
    } else if (data.response) {
      responseText = data.response;
    } else if (data.output) {
      responseText = data.output;
    }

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
