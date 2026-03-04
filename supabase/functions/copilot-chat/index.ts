const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version, x-opaque-token, x-csrf-token',
};

/**
 * Copilot Chat Edge Function
 * 
 * Primary: M365 Agents SDK (Dataverse-backed API)
 * Fallback: Direct Line channel (when SDK returns 403 due to missing Power Platform permissions)
 */

// ==================== M365 Agents SDK ====================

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
    throw new Error(`Failed to get Entra ID token: ${response.status}`);
  }

  const data = await response.json();
  return data.access_token;
}

// ==================== Direct Line ====================

async function directLineStartConversation(secret: string) {
  const response = await fetch('https://directline.botframework.com/v3/directline/conversations', {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${secret}` },
  });

  if (!response.ok) {
    const errorText = await response.text();
    console.error('Direct Line start error:', response.status, errorText);
    throw new Error(`Direct Line start failed: ${response.status}`);
  }

  return await response.json();
}

async function directLineSendMessage(token: string, conversationId: string, message: string) {
  const url = `https://directline.botframework.com/v3/directline/conversations/${conversationId}/activities`;
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      type: 'message',
      from: { id: 'user' },
      text: message,
    }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Direct Line send failed: ${response.status} - ${errorText}`);
  }

  return await response.json();
}

async function directLinePollResponse(token: string, conversationId: string, watermark?: string) {
  const maxAttempts = 60;
  let attempts = 0;
  let currentWatermark = watermark;

  while (attempts < maxAttempts) {
    await new Promise((r) => setTimeout(r, 1000));
    attempts++;

    const url = `https://directline.botframework.com/v3/directline/conversations/${conversationId}/activities${currentWatermark ? `?watermark=${currentWatermark}` : ''}`;
    const response = await fetch(url, {
      headers: { 'Authorization': `Bearer ${token}` },
    });

    if (!response.ok) {
      console.error('Direct Line poll error:', response.status);
      continue;
    }

    const data = await response.json();
    currentWatermark = data.watermark;
    const activities = data.activities || [];

    const botMessages = activities.filter(
      (a: any) => a.type === 'message' && a.from?.id !== 'user'
    );

    if (botMessages.length > 0) {
      const latest = botMessages[botMessages.length - 1];

      // Check for OAuth/sign-in attachments
      let requiresAuth = false;
      let oauthSignInUrl: string | null = null;

      if (latest.attachments?.length > 0) {
        for (const att of latest.attachments) {
          if (
            att.contentType === 'application/vnd.microsoft.card.oauth' ||
            att.contentType === 'application/vnd.microsoft.card.signin'
          ) {
            requiresAuth = true;
            const buttons = att.content?.buttons || [];
            for (const btn of buttons) {
              if (btn.type === 'signin' || btn.type === 'openUrl') {
                oauthSignInUrl = btn.value;
                break;
              }
            }
            break;
          }
        }
      }

      let botText = latest.text || '';
      if (!botText && latest.attachments?.length > 0) {
        const att = latest.attachments[0];
        if (att.content?.body) {
          botText = att.content.body
            .filter((b: any) => b.type === 'TextBlock')
            .map((b: any) => b.text)
            .join('\n');
        } else if (att.content?.text) {
          botText = att.content.text;
        }
      }

      if (botText || requiresAuth) {
        return {
          response: botText || 'Authentication required. Please sign in to continue.',
          watermark: currentWatermark,
          requiresAuth,
          oauthSignInUrl,
        };
      }
    }
  }

  return { response: 'The agent is still processing. Please try again.', watermark: currentWatermark, requiresAuth: false, oauthSignInUrl: null };
}

// ==================== Main Handler ====================

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { action, conversationId, message, token: clientToken, watermark: clientWatermark } = await req.json();

    const connectionString = Deno.env.get('COPILOT_CONNECTION_STRING');
    const directLineSecret = Deno.env.get('COPILOT_DIRECTLINE_SECRET');
    const tenantId = Deno.env.get('SHAREPOINT_TENANT_ID');
    const clientId = Deno.env.get('SHAREPOINT_CLIENT_ID');
    const clientSecret = Deno.env.get('SHAREPOINT_CLIENT_SECRET');

    const canUseSDK = connectionString && tenantId && clientId && clientSecret;
    const canUseDirectLine = !!directLineSecret;

    if (!canUseSDK && !canUseDirectLine) {
      return new Response(JSON.stringify({ error: 'No Copilot channel configured. Set COPILOT_CONNECTION_STRING or COPILOT_DIRECTLINE_SECRET.' }), {
        status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // ========== START ==========
    if (action === 'start') {
      // Try SDK first, fallback to Direct Line on 403
      if (canUseSDK) {
        try {
          console.log('[copilot-chat] Trying M365 Agents SDK...');
          const entraToken = await getEntraIdToken(tenantId!, clientId!, clientSecret!);
          const config = parseConnectionString(connectionString!);

          const response = await fetch(config.conversationsUrl, {
            method: 'POST',
            headers: { 'Authorization': `Bearer ${entraToken}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({}),
          });

          if (response.ok) {
            const data = await response.json();
            console.log('[copilot-chat] SDK conversation started:', data.conversationId);
            return new Response(JSON.stringify({
              success: true, conversationId: data.conversationId, token: null, channel: 'sdk',
            }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
          }

          console.warn(`[copilot-chat] SDK returned ${response.status}, falling back to Direct Line`);
          await response.text(); // consume body
        } catch (sdkErr) {
          console.warn('[copilot-chat] SDK error, falling back to Direct Line:', sdkErr);
        }
      }

      // Direct Line fallback
      if (canUseDirectLine) {
        console.log('[copilot-chat] Starting via Direct Line...');
        const data = await directLineStartConversation(directLineSecret!);
        console.log('[copilot-chat] Direct Line conversation started:', data.conversationId);
        return new Response(JSON.stringify({
          success: true, conversationId: data.conversationId, token: data.token, channel: 'directline',
        }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }

      return new Response(JSON.stringify({ error: 'All channels failed to start conversation.' }), {
        status: 502, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // ========== SEND ==========
    if (action === 'send') {
      if (!conversationId || !message) {
        return new Response(JSON.stringify({ error: 'conversationId and message are required' }), {
          status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      // Use Direct Line token if provided, otherwise try SDK
      const dlToken = clientToken || directLineSecret;

      if (dlToken) {
        console.log('[copilot-chat] Sending via Direct Line...');
        await directLineSendMessage(dlToken, conversationId, message);
        const result = await directLinePollResponse(dlToken, conversationId, clientWatermark);

        const payload: any = { success: true, response: result.response, watermark: result.watermark };
        if (result.requiresAuth) {
          payload.requiresAuth = true;
          payload.oauthSignInUrl = result.oauthSignInUrl;
        }
        return new Response(JSON.stringify(payload), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      return new Response(JSON.stringify({ error: 'No valid token for sending messages.' }), {
        status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    return new Response(JSON.stringify({ error: 'Invalid action. Use "start" or "send".' }), {
      status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });

  } catch (error) {
    console.error('[copilot-chat] Error:', error);
    return new Response(JSON.stringify({ error: error.message || 'Internal server error' }), {
      status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
