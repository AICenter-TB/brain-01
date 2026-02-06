import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.3";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const N8N_BASE_URL = 'https://thebakery.app.n8n.cloud';
const WORKFLOW_ID = 'OMMJx_razWcCfPcO2RvD0';

// URL do Webhook de produção do n8n (via secret)
const WEBHOOK_PRODUCTION_URL = Deno.env.get('N8N_BRAIN_WEBHOOK_URL') || '';

// Bakery external database credentials
const BAKERY_URL = Deno.env.get('BAKERY_SUPABASE_URL') || '';
const BAKERY_KEY = Deno.env.get('BAKERY_SUPABASE_SERVICE_KEY') || '';

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const { message, sessionId, action } = await req.json();
    const currentSessionId = sessionId || `session-${crypto.randomUUID()}`;

    // Action: Load chat history for a session
    if (action === 'loadHistory') {
      console.log('[n8n-brain-chat] Loading history for session:', currentSessionId);
      
      if (!BAKERY_URL || !BAKERY_KEY) {
        return new Response(
          JSON.stringify({ messages: [], sessionId: currentSessionId }),
          { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      const bakeryClient = createClient(BAKERY_URL, BAKERY_KEY);
      
      const { data: history, error } = await bakeryClient
        .from('chat_history')
        .select('message')
        .eq('session_id', currentSessionId)
        .order('id', { ascending: true });

      if (error) {
        console.error('[n8n-brain-chat] Error loading history:', error);
        return new Response(
          JSON.stringify({ messages: [], sessionId: currentSessionId, error: error.message }),
          { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      // Transform chat_history format to frontend format
      const messages = (history || []).map((row: any, index: number) => {
        const msg = row.message;
        return {
          id: `history-${index}`,
          role: msg.type === 'human' ? 'user' : 'assistant',
          content: msg.content,
          timestamp: new Date().toISOString(),
        };
      });

      console.log('[n8n-brain-chat] Loaded', messages.length, 'messages from history');

      return new Response(
        JSON.stringify({ messages, sessionId: currentSessionId, success: true }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Action: Send message to n8n
    if (!message) {
      return new Response(
        JSON.stringify({ error: 'Message is required' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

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

    // Persist chat history in external Bakery DB (defensive; never blocks response)
    try {
      if (BAKERY_URL && BAKERY_KEY) {
        const bakeryClient = createClient(BAKERY_URL, BAKERY_KEY);
        const toPersist = [
          {
            session_id: currentSessionId,
            message: {
              type: 'human',
              content: message,
            },
          },
          {
            session_id: currentSessionId,
            message: {
              type: 'ai',
              content: finalResponse,
            },
          },
        ];

        const { data: persistedRows, error: persistError } = await bakeryClient
          .from('chat_history')
          .insert(toPersist)
          .select('id')
          .limit(2);

        if (persistError) {
          console.error('[n8n-brain-chat] Error persisting history:', persistError);
        } else {
          console.log(
            '[n8n-brain-chat] Persisted history rows:',
            Array.isArray(persistedRows) ? persistedRows.length : 0
          );
        }
      } else {
        console.log('[n8n-brain-chat] Bakery credentials not set; skipping history persist');
      }
    } catch (persistErr) {
      console.error('[n8n-brain-chat] Persist history unexpected error:', persistErr);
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
