import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.3";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

/*
 * IMPORTANTE: O workflow BRAIN-HÍBRIDO usa um Chat Trigger do n8n, que NÃO expõe
 * um endpoint de webhook acessível externamente. O Chat Trigger é projetado apenas
 * para a interface de chat embutida do n8n.
 * 
 * SOLUÇÃO RECOMENDADA:
 * 1. No n8n, edite o workflow "BRAIN-HÍBRIDO"
 * 2. Adicione um nó "Webhook" como trigger adicional (ou substitua o Chat Trigger)
 * 3. Configure o Webhook para aceitar POST com os campos: chatInput, sessionId
 * 4. Conecte o Webhook ao mesmo AI Agent que o Chat Trigger usa
 * 5. Após ativar, copie a URL de produção do Webhook e atualize aqui
 * 
 * Por enquanto, esta função retorna uma mensagem informativa.
 */

const N8N_BASE_URL = 'https://thebakery.app.n8n.cloud';
const WORKFLOW_ID = 'OMMJx_razWcCfPcO2RvD0';

// URL do Webhook de produção do n8n
const WEBHOOK_PRODUCTION_URL = 'https://thebakery.app.n8n.cloud/webhook/d53b59f6-c8d8-41a5-a93c-6e6187b87d22';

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

    const currentSessionId = sessionId || `session-${crypto.randomUUID()}`;
    console.log('[n8n-brain-chat] Processing message:', message.substring(0, 100));

    // Check if webhook URL is configured
    if (!WEBHOOK_PRODUCTION_URL) {
      console.log('[n8n-brain-chat] Webhook URL not configured - returning setup instructions');
      
      return new Response(
        JSON.stringify({ 
          response: `⚠️ **Configuração Necessária**\n\nO workflow BRAIN-HÍBRIDO no n8n usa um **Chat Trigger**, que não pode ser chamado via API externa.\n\n**Para resolver:**\n1. Acesse o n8n: ${N8N_BASE_URL}/workflow/${WORKFLOW_ID}\n2. Adicione um nó **Webhook** como trigger\n3. Conecte-o ao AI Agent\n4. Ative o workflow e copie a URL de produção do Webhook\n5. Atualize a Edge Function com essa URL\n\nAlternativamente, use a interface de chat diretamente no n8n.`,
          success: false,
          requiresSetup: true,
          workflowUrl: `${N8N_BASE_URL}/workflow/${WORKFLOW_ID}`,
          sessionId: currentSessionId
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Call the webhook when configured
    const response = await fetch(WEBHOOK_PRODUCTION_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        chatInput: message,
        sessionId: currentSessionId,
        action: 'sendMessage',
      }),
    });

    // Get response as text first to handle empty/non-JSON responses
    const responseText = await response.text();
    console.log('[n8n-brain-chat] Raw response status:', response.status);
    console.log('[n8n-brain-chat] Raw response length:', responseText.length);
    console.log('[n8n-brain-chat] Raw response preview:', responseText.substring(0, 500));

    if (!response.ok) {
      console.error('[n8n-brain-chat] Webhook error:', response.status, responseText.substring(0, 500));
      throw new Error(`n8n webhook returned ${response.status}: ${responseText.substring(0, 200)}`);
    }

    // Handle empty response
    if (!responseText || responseText.trim() === '') {
      console.error('[n8n-brain-chat] Empty response from n8n webhook');
      return new Response(
        JSON.stringify({ 
          response: 'O workflow n8n não retornou uma resposta. Verifique se o nó "Respond to Webhook" está configurado corretamente.',
          success: false,
          sessionId: currentSessionId 
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Try to parse as JSON with defensive handling
    let data: unknown;
    try {
      data = JSON.parse(responseText);
    } catch (parseError) {
      console.log('[n8n-brain-chat] Response is not JSON, treating as plain text');
      // If it's not JSON, treat the raw text as the response
      return new Response(
        JSON.stringify({ response: responseText, success: true, sessionId: currentSessionId }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    console.log('[n8n-brain-chat] Parsed response:', JSON.stringify(data).substring(0, 300));

    // Extract response from various possible formats
    let finalResponse: string;
    if (typeof data === 'string') {
      finalResponse = data;
    } else if (typeof data === 'object' && data !== null) {
      const obj = data as Record<string, unknown>;
      finalResponse = String(
        obj.response ?? 
        obj.output ?? 
        obj.text ?? 
        obj.answer ?? 
        obj.message ??
        obj.data ??
        JSON.stringify(data)
      );
    } else {
      finalResponse = String(data);
    }

    return new Response(
      JSON.stringify({ response: finalResponse, success: true, sessionId: currentSessionId }),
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
