const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version, x-opaque-token, x-csrf-token',
};

/**
 * Copilot Chat Edge Function
 * 
 * Usa a Connection String do SDK de Agentes do Microsoft 365
 * para comunicação direta com o Copilot Studio via Dataverse-backed API.
 * 
 * Fluxo:
 * 1. POST /conversations -> cria conversa
 * 2. POST /conversations/{id}/activities -> envia mensagem
 * 3. GET /conversations/{id}/activities -> recebe resposta (polling)
 */

function parseConnectionString(connectionString: string) {
  // A connection string é a URL completa do endpoint de conversas
  // Ex: https://xxx.environment.api.powerplatform.com/copilotstudio/dataverse-backed/authenticated/bots/botname/conversations?api-version=2022-03-01-preview
  const url = new URL(connectionString);
  const basePath = url.pathname.replace(/\/conversations\/?$/, '');
  const apiVersion = url.searchParams.get('api-version') || '2022-03-01-preview';
  
  return {
    baseUrl: `${url.origin}${basePath}`,
    apiVersion,
    conversationsUrl: connectionString,
  };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const connectionString = Deno.env.get('COPILOT_CONNECTION_STRING');
    if (!connectionString) {
      return new Response(JSON.stringify({ error: 'Missing COPILOT_CONNECTION_STRING' }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const config = parseConnectionString(connectionString);
    const { action, conversationId, message, token: clientToken, watermark: clientWatermark } = await req.json();

    // ========== START: Criar nova conversa ==========
    if (action === 'start') {
      console.log('Starting new conversation via M365 Agents SDK...');

      const response = await fetch(config.conversationsUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({}),
      });

      if (!response.ok) {
        const errorText = await response.text();
        console.error('Start conversation error:', response.status, errorText);
        return new Response(JSON.stringify({ 
          error: `Failed to start conversation: ${response.status}`, 
          details: errorText 
        }), {
          status: response.status,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const data = await response.json();
      console.log('Conversation started:', data.conversationId);

      return new Response(JSON.stringify({
        success: true,
        conversationId: data.conversationId,
        token: data.token || null,
      }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // ========== SEND: Enviar mensagem ==========
    if (action === 'send') {
      if (!conversationId || !message) {
        return new Response(JSON.stringify({ error: 'conversationId and message are required' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const activitiesUrl = `${config.baseUrl}/conversations/${conversationId}/activities?api-version=${config.apiVersion}`;

      // Enviar a mensagem do usuário
      const sendHeaders: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (clientToken) {
        sendHeaders['Authorization'] = `Bearer ${clientToken}`;
      }

      const sendResponse = await fetch(activitiesUrl, {
        method: 'POST',
        headers: sendHeaders,
        body: JSON.stringify({
          type: 'message',
          from: { id: 'user' },
          text: message,
        }),
      });

      if (!sendResponse.ok) {
        const errorText = await sendResponse.text();
        console.error('Send message error:', sendResponse.status, errorText);
        return new Response(JSON.stringify({ 
          error: `Failed to send message: ${sendResponse.status}`, 
          details: errorText 
        }), {
          status: sendResponse.status,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const sendData = await sendResponse.json();
      console.log('Message sent, activity id:', sendData.id);

      // ========== POLL: Aguardar resposta do bot ==========
      let botResponse: string | null = null;
      let oauthSignInUrl: string | null = null;
      let requiresAuth = false;
      let watermark: string | undefined = clientWatermark || undefined;
      let attempts = 0;
      const maxAttempts = 60;

      while (attempts < maxAttempts) {
        await new Promise((resolve) => setTimeout(resolve, 1000));
        attempts++;

        const pollUrl = watermark
          ? `${activitiesUrl}&watermark=${watermark}`
          : activitiesUrl;

        const pollHeaders: Record<string, string> = {};
        if (clientToken) {
          pollHeaders['Authorization'] = `Bearer ${clientToken}`;
        }

        const activitiesResponse = await fetch(pollUrl, {
          method: 'GET',
          headers: pollHeaders,
        });

        if (!activitiesResponse.ok) {
          console.error('Poll error:', activitiesResponse.status);
          continue;
        }

        const activitiesData = await activitiesResponse.json();
        watermark = activitiesData.watermark;
        const activities = activitiesData.activities || [];

        // Filtrar mensagens do bot (não do usuário)
        const botMessages = activities.filter(
          (a: any) => a.type === 'message' && a.from?.id !== 'user'
        );

        // Verificar eventos OAuth
        const oauthEvents = activities.filter(
          (a: any) => (a.type === 'event' || a.type === 'invoke') && a.from?.id !== 'user'
        );

        if (oauthEvents.length > 0) {
          console.log('OAuth events found:', JSON.stringify(oauthEvents.map((e: any) => ({ 
            type: e.type, name: e.name 
          }))));
        }

        if (botMessages.length > 0) {
          const latestBot = botMessages[botMessages.length - 1];

          // Verificar attachments OAuth
          if (latestBot.attachments?.length > 0) {
            console.log('Bot attachments:', JSON.stringify(latestBot.attachments.map((a: any) => ({
              contentType: a.contentType,
              hasContent: !!a.content,
            }))));

            for (const attachment of latestBot.attachments) {
              if (
                attachment.contentType === 'application/vnd.microsoft.card.oauth' ||
                attachment.contentType === 'application/vnd.microsoft.card.signin'
              ) {
                requiresAuth = true;
                const buttons = attachment.content?.buttons || [];
                for (const btn of buttons) {
                  if (btn.type === 'signin' || btn.type === 'openUrl') {
                    oauthSignInUrl = btn.value;
                    break;
                  }
                }
                if (!oauthSignInUrl && attachment.content?.tokenExchangeResource?.uri) {
                  oauthSignInUrl = attachment.content.tokenExchangeResource.uri;
                }
                botResponse = latestBot.text || 'Authentication required. Please sign in to continue.';
                break;
              }
            }
          }

          if (requiresAuth) break;

          // Resposta normal
          botResponse = latestBot.text || '';

          // Verificar adaptive cards se não houver texto
          if (!botResponse && latestBot.attachments?.length > 0) {
            const attachment = latestBot.attachments[0];
            if (attachment.content?.body) {
              botResponse = attachment.content.body
                .filter((b: any) => b.type === 'TextBlock')
                .map((b: any) => b.text)
                .join('\n');
            } else if (attachment.content?.text) {
              botResponse = attachment.content.text;
            }
          }

          if (botResponse) break;
        }
      }

      if (!botResponse) {
        return new Response(JSON.stringify({
          success: true,
          response: 'The agent is still processing. Please try again.',
        }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const responsePayload: any = { success: true, response: botResponse, watermark };
      if (requiresAuth) {
        responsePayload.requiresAuth = true;
        responsePayload.oauthSignInUrl = oauthSignInUrl;
      }

      return new Response(JSON.stringify(responsePayload), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    return new Response(JSON.stringify({ error: 'Invalid action. Use "start" or "send".' }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });

  } catch (error) {
    console.error('Copilot chat error:', error);
    return new Response(JSON.stringify({ error: error.message || 'Internal server error' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
