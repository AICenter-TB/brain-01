const corsHeaders = {
  'Access-Control-Allow-Origin': 'https://brain.thebakery.com',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version, x-opaque-token, x-csrf-token',
};

/**
 * Copilot Chat Edge Function
 * 
 * Fluxo principal: Microsoft Auth → Token Endpoint → Direct Line autenticado
 * Fallback: Direct Line com secret (sem autenticação do usuário)
 */

// ==================== Token Endpoint (Authenticated DL Token) ====================

async function getAuthenticatedDLToken(tokenEndpoint: string, microsoftToken: string) {
  console.log('[copilot-chat] Getting authenticated DL token from token endpoint...');
  
  const response = await fetch(tokenEndpoint, {
    method: 'GET',
    headers: {
      'Authorization': `Bearer ${microsoftToken}`,
    },
  });

  if (!response.ok) {
    const errorText = await response.text();
    console.error('[copilot-chat] Token endpoint error:', response.status, errorText);
    throw new Error(`Token endpoint failed: ${response.status} - ${errorText}`);
  }

  const data = await response.json();
  console.log('[copilot-chat] Authenticated DL token obtained, conversationId:', data.conversationId);
  return data;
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
    const { action, conversationId, message, token: clientToken, watermark: clientWatermark, microsoftToken } = await req.json();

    const tokenEndpoint = Deno.env.get('COPILOT_TOKEN_ENDPOINT');
    const directLineSecret = Deno.env.get('COPILOT_DIRECTLINE_SECRET');

    // ========== START ==========
    if (action === 'start') {
      // Strategy 1: If Microsoft token provided, use token endpoint for authenticated DL
      if (microsoftToken && tokenEndpoint) {
        try {
          console.log('[copilot-chat] Starting authenticated conversation via token endpoint...');
          const data = await getAuthenticatedDLToken(tokenEndpoint, microsoftToken);
          return new Response(JSON.stringify({
            success: true,
            conversationId: data.conversationId,
            token: data.token,
            channel: 'authenticated-directline',
          }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
        } catch (tokenErr: any) {
          console.warn('[copilot-chat] Authenticated token endpoint failed:', tokenErr.message);
          // Fall through to unauthenticated Direct Line
        }
      }

      // Strategy 2: Unauthenticated Direct Line (fallback)
      if (directLineSecret) {
        console.log('[copilot-chat] Starting via unauthenticated Direct Line...');
        const data = await directLineStartConversation(directLineSecret);
        console.log('[copilot-chat] Direct Line conversation started:', data.conversationId);
        return new Response(JSON.stringify({
          success: true,
          conversationId: data.conversationId,
          token: data.token,
          channel: 'directline',
        }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }

      return new Response(JSON.stringify({ error: 'No Copilot channel configured.' }), {
        status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // ========== SEND ==========
    if (action === 'send') {
      if (!conversationId || !message) {
        return new Response(JSON.stringify({ error: 'conversationId and message are required' }), {
          status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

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
    return new Response(JSON.stringify({ error: (error as Error)?.message || 'Internal server error' }), {
      status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
