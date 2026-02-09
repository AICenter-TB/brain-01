import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version, x-opaque-token, x-csrf-token',
};

// Cache OAuth token in memory
let cachedToken: { token: string; expiresAt: number } | null = null;

async function getOAuthToken(tenantId: string, clientId: string, clientSecret: string): Promise<string> {
  // Return cached token if still valid (with 60s buffer)
  if (cachedToken && cachedToken.expiresAt > Date.now() + 60000) {
    return cachedToken.token;
  }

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
    console.error('OAuth token error:', errorText);
    throw new Error(`Failed to obtain OAuth token: ${response.status}`);
  }

  const data = await response.json();
  cachedToken = {
    token: data.access_token,
    expiresAt: Date.now() + (data.expires_in * 1000),
  };

  return cachedToken.token;
}

const COPILOT_BOT_URL = 'https://default30b58c23bd3c497fa30d936294222a.50.environment.api.powerplatform.com/copilotstudio/dataverse-backed/authenticated/bots/copilots_header_159e6';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const tenantId = Deno.env.get('SHAREPOINT_TENANT_ID');
    const clientId = Deno.env.get('SHAREPOINT_CLIENT_ID');
    const clientSecret = Deno.env.get('SHAREPOINT_CLIENT_SECRET');

    if (!tenantId || !clientId || !clientSecret) {
      return new Response(JSON.stringify({ error: 'Missing Azure credentials' }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const { action, conversationId, message } = await req.json();
    const token = await getOAuthToken(tenantId, clientId, clientSecret);
    console.log('OAuth token obtained successfully, length:', token.length);

    // Action: start a new conversation
    if (action === 'start') {
      const url = `${COPILOT_BOT_URL}/conversations?api-version=2022-03-01-preview`;
      console.log('Starting conversation at:', url);
      
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({}),
      });

      if (!response.ok) {
        const errorText = await response.text();
        console.error('Start conversation error:', response.status, errorText);
        return new Response(JSON.stringify({ error: `Failed to start conversation: ${response.status}`, details: errorText }), {
          status: response.status,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const data = await response.json();
      return new Response(JSON.stringify({ success: true, conversationId: data.conversationId }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Action: send a message
    if (action === 'send') {
      if (!conversationId || !message) {
        return new Response(JSON.stringify({ error: 'conversationId and message are required' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      // Send user message
      const sendResponse = await fetch(
        `${COPILOT_BOT_URL}/conversations/${conversationId}/activities?api-version=2022-03-01-preview`,
        {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            type: 'message',
            text: message,
          }),
        }
      );

      if (!sendResponse.ok) {
        const errorText = await sendResponse.text();
        console.error('Send message error:', sendResponse.status, errorText);
        return new Response(JSON.stringify({ error: `Failed to send message: ${sendResponse.status}`, details: errorText }), {
          status: sendResponse.status,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      // Poll for bot response (the bot takes time to respond)
      let botResponse = null;
      let attempts = 0;
      const maxAttempts = 30; // 30 seconds max

      while (attempts < maxAttempts) {
        await new Promise((resolve) => setTimeout(resolve, 1000));
        attempts++;

        const activitiesResponse = await fetch(
          `${COPILOT_BOT_URL}/conversations/${conversationId}/activities?api-version=2022-03-01-preview`,
          {
            method: 'GET',
            headers: {
              'Authorization': `Bearer ${token}`,
            },
          }
        );

        if (!activitiesResponse.ok) {
          continue;
        }

        const activitiesData = await activitiesResponse.json();
        const activities = activitiesData.activities || [];

        // Find the latest bot message (not from user)
        const botMessages = activities.filter(
          (a: any) => a.type === 'message' && a.from?.role === 'bot'
        );

        if (botMessages.length > 0) {
          const latestBot = botMessages[botMessages.length - 1];
          botResponse = latestBot.text || latestBot.attachments?.[0]?.content?.text || '';
          break;
        }
      }

      if (!botResponse) {
        return new Response(JSON.stringify({ 
          success: true, 
          response: 'The agent is still processing. Please try again.' 
        }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      return new Response(JSON.stringify({ success: true, response: botResponse }), {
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
