const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version, x-opaque-token, x-csrf-token',
};

/**
 * Copilot Chat Edge Function
 * 
 * Usa a Connection String do SDK de Agentes do Microsoft 365
 * com autenticação via Microsoft Entra ID (Client Credentials).
 */

function parseConnectionString(connectionString: string) {
  const url = new URL(connectionString);
  const basePath = url.pathname.replace(/\/conversations\/?$/, '');
  const apiVersion = url.searchParams.get('api-version') || '2022-03-01-preview';
  
  return {
    baseUrl: `${url.origin}${basePath}`,
    apiVersion,
    conversationsUrl: connectionString,
  };
}

async function getEntraIdToken(tenantId: string, clientId: string, clientSecret: string): Promise<string> {
  const tokenUrl = `https://login.microsoftonline.com/${tenantId}/oauth2/v2.0/token`;
  
  const body = new URLSearchParams({
    grant_type: 'client_credentials',
    client_id: clientId,
    client_secret: clientSecret,
    scope: 'https://api.powerplatform.com/.default',
  });

  const response = await fetch(tokenUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });

  if (!response.ok) {
    const errorText = await response.text();
    console.error('Entra ID token error:', response.status, errorText);
    throw new Error(`Failed to get Entra ID token: ${response.status} - ${errorText}`);
  }

  const data = await response.json();
  return data.access_token;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const connectionString = Deno.env.get('COPILOT_CONNECTION_STRING');
    const tenantId = Deno.env.get('SHAREPOINT_TENANT_ID');
    const clientId = Deno.env.get('SHAREPOINT_CLIENT_ID');
    const clientSecret = Deno.env.get('SHAREPOINT_CLIENT_SECRET');

    if (!connectionString) {
      return new Response(JSON.stringify({ error: 'Missing COPILOT_CONNECTION_STRING' }), {
        status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (!tenantId || !clientId || !clientSecret) {
      return new Response(JSON.stringify({ error: 'Missing Azure AD credentials (SHAREPOINT_TENANT_ID, SHAREPOINT_CLIENT_ID, SHAREPOINT_CLIENT_SECRET)' }), {
        status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const config = parseConnectionString(connectionString);
    const { action, conversationId, message, watermark: clientWatermark } = await req.json();

    // Obter token Entra ID
    console.log('Acquiring Entra ID token...');
    const entraToken = await getEntraIdToken(tenantId, clientId, clientSecret);
    console.log('Entra ID token acquired successfully');

    const authHeaders = {
      'Authorization': `Bearer ${entraToken}`,
      'Content-Type': 'application/json',
    };

    // ========== START: Criar nova conversa ==========
    if (action === 'start') {
      console.log('Starting new conversation via M365 Agents SDK...');

      console.log('Conversation URL:', config.conversationsUrl);
      console.log('Token preview:', entraToken.substring(0, 20) + '...');
      
      const response = await fetch(config.conversationsUrl, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({}),
      });

      if (!response.ok) {
        const errorText = await response.text();
        console.error('Start conversation error:', response.status, errorText);
        console.error('Response headers:', JSON.stringify(Object.fromEntries(response.headers.entries())));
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
        token: null,
      }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // ========== SEND: Enviar mensagem ==========
    if (action === 'send') {
      if (!conversationId || !message) {
        return new Response(JSON.stringify({ error: 'conversationId and message are required' }), {
          status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const activitiesUrl = `${config.baseUrl}/conversations/${conversationId}/activities?api-version=${config.apiVersion}`;

      const sendResponse = await fetch(activitiesUrl, {
        method: 'POST',
        headers: authHeaders,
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

        const activitiesResponse = await fetch(pollUrl, {
          method: 'GET',
          headers: { 'Authorization': `Bearer ${entraToken}` },
        });

        if (!activitiesResponse.ok) {
          console.error('Poll error:', activitiesResponse.status);
          continue;
        }

        const activitiesData = await activitiesResponse.json();
        watermark = activitiesData.watermark;
        const activities = activitiesData.activities || [];

        const botMessages = activities.filter(
          (a: any) => a.type === 'message' && a.from?.id !== 'user'
        );

        if (botMessages.length > 0) {
          const latestBot = botMessages[botMessages.length - 1];

          // Verificar attachments OAuth
          if (latestBot.attachments?.length > 0) {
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
                botResponse = latestBot.text || 'Authentication required. Please sign in to continue.';
                break;
              }
            }
          }

          if (requiresAuth) break;

          botResponse = latestBot.text || '';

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
      status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });

  } catch (error) {
    console.error('Copilot chat error:', error);
    return new Response(JSON.stringify({ error: error.message || 'Internal server error' }), {
      status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
