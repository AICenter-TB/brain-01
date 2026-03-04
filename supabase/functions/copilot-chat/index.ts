const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version, x-opaque-token, x-csrf-token',
};

/**
 * Copilot Chat Edge Function
 * 
 * Fluxo correto do Direct Line conforme documentação Microsoft:
 * 1. POST /tokens/generate (com Secret) → gera Token temporário
 * 2. POST /conversations (com Token) → inicia conversa
 * 3. POST /conversations/{id}/activities (com Token) → envia mensagem
 * 4. GET /conversations/{id}/activities?watermark= (com Token) → recebe resposta
 */

const DIRECTLINE_BASE = 'https://directline.botframework.com/v3/directline';

// ==================== Direct Line ====================

/**
 * Passo 1: Gera um token temporário a partir do segredo.
 * O segredo NUNCA deve ser exposto ao frontend — apenas o token gerado.
 */
async function generateTokenFromSecret(secret: string): Promise<{ token: string; conversationId: string; expiresIn: number }> {
  console.log('[copilot-chat] Step 1: Generating token from secret...');
  const response = await fetch(`${DIRECTLINE_BASE}/tokens/generate`, {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${secret}` },
  });

  if (!response.ok) {
    const errorText = await response.text();
    console.error('[copilot-chat] Token generation error:', response.status, errorText);
    throw new Error(`Failed to generate Direct Line token: ${response.status}`);
  }

  const data = await response.json();
  console.log('[copilot-chat] Token generated successfully. conversationId:', data.conversationId, 'expires_in:', data.expires_in);
  return {
    token: data.token,
    conversationId: data.conversationId,
    expiresIn: data.expires_in,
  };
}

/**
 * Passo 2: Inicia uma conversa usando o token gerado (NÃO o segredo).
 */
async function startConversationWithToken(token: string): Promise<{ conversationId: string; streamUrl: string }> {
  console.log('[copilot-chat] Step 2: Starting conversation with token...');
  const response = await fetch(`${DIRECTLINE_BASE}/conversations`, {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${token}` },
  });

  if (!response.ok) {
    const errorText = await response.text();
    console.error('[copilot-chat] Start conversation error:', response.status, errorText);
    throw new Error(`Direct Line start conversation failed: ${response.status}`);
  }

  const data = await response.json();
  console.log('[copilot-chat] Conversation started:', data.conversationId);
  return {
    conversationId: data.conversationId,
    streamUrl: data.streamUrl || '',
  };
}

/**
 * Passo 3: Envia mensagem para o agente usando o token.
 */
async function sendMessage(token: string, conversationId: string, message: string) {
  console.log('[copilot-chat] Step 3: Sending message to conversation:', conversationId);
  const url = `${DIRECTLINE_BASE}/conversations/${conversationId}/activities`;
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

/**
 * Passo 4: Polling para receber a resposta do agente.
 * Usa watermark para garantir que só mensagens novas sejam retornadas.
 */
async function pollResponse(token: string, conversationId: string, watermark?: string) {
  const maxAttempts = 60;
  let attempts = 0;
  let currentWatermark = watermark;

  while (attempts < maxAttempts) {
    await new Promise((r) => setTimeout(r, 1000));
    attempts++;

    const url = `${DIRECTLINE_BASE}/conversations/${conversationId}/activities${currentWatermark ? `?watermark=${currentWatermark}` : ''}`;
    const response = await fetch(url, {
      headers: { 'Authorization': `Bearer ${token}` },
    });

    if (!response.ok) {
      console.error('[copilot-chat] Poll error:', response.status);
      continue;
    }

    const data = await response.json();
    currentWatermark = data.watermark;
    const activities = data.activities || [];

    // Filtra apenas mensagens do bot (não do usuário)
    const botMessages = activities.filter(
      (a: any) => a.type === 'message' && a.from?.id !== 'user'
    );

    if (botMessages.length > 0) {
      const latest = botMessages[botMessages.length - 1];

      // Verifica se o bot está pedindo autenticação OAuth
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

      // Extrai texto da resposta (pode vir no body de cards adaptivos)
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

  return {
    response: 'The agent is still processing. Please try again.',
    watermark: currentWatermark,
    requiresAuth: false,
    oauthSignInUrl: null,
  };
}

// ==================== Main Handler ====================

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { action, conversationId, message, token: clientToken, watermark: clientWatermark } = await req.json();

    const directLineSecret = Deno.env.get('COPILOT_DIRECTLINE_SECRET');

    if (!directLineSecret) {
      return new Response(JSON.stringify({
        error: 'COPILOT_DIRECTLINE_SECRET not configured. Set it in Supabase Edge Function secrets.',
      }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // ========== START ==========
    if (action === 'start') {
      // Passo 1: Gera token a partir do segredo (segredo fica no backend)
      const tokenData = await generateTokenFromSecret(directLineSecret);

      // Passo 2: Inicia conversa com o token gerado
      const conversation = await startConversationWithToken(tokenData.token);

      console.log('[copilot-chat] Full start flow complete. conversationId:', conversation.conversationId);

      return new Response(JSON.stringify({
        success: true,
        conversationId: conversation.conversationId,
        token: tokenData.token, // Token temporário (expira em ~30min), seguro para o frontend
        channel: 'directline',
      }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // ========== SEND ==========
    if (action === 'send') {
      if (!conversationId || !message) {
        return new Response(JSON.stringify({ error: 'conversationId and message are required' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      // Usa o token do cliente (gerado no start). Fallback: gera novo token.
      let activeToken = clientToken;
      if (!activeToken) {
        console.log('[copilot-chat] No client token provided, generating new token...');
        const tokenData = await generateTokenFromSecret(directLineSecret);
        activeToken = tokenData.token;
      }

      console.log('[copilot-chat] Sending message via Direct Line...');
      await sendMessage(activeToken, conversationId, message);
      const result = await pollResponse(activeToken, conversationId, clientWatermark);

      const payload: any = {
        success: true,
        response: result.response,
        watermark: result.watermark,
      };

      if (result.requiresAuth) {
        payload.requiresAuth = true;
        payload.oauthSignInUrl = result.oauthSignInUrl;
      }

      return new Response(JSON.stringify(payload), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    return new Response(JSON.stringify({ error: 'Invalid action. Use "start" or "send".' }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });

  } catch (error) {
    console.error('[copilot-chat] Error:', error);
    return new Response(JSON.stringify({ error: error.message || 'Internal server error' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
