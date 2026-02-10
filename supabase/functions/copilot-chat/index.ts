const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version, x-opaque-token, x-csrf-token',
};

const DIRECTLINE_URL = 'https://directline.botframework.com/v3/directline';

async function getDirectLineToken(secret: string): Promise<string> {
  const response = await fetch(`${DIRECTLINE_URL}/tokens/generate`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${secret}`,
    },
  });

  if (!response.ok) {
    const errorText = await response.text();
    console.error('DirectLine token error:', response.status, errorText);
    throw new Error(`Failed to get DirectLine token: ${response.status}`);
  }

  const data = await response.json();
  return data.token;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const directLineSecret = Deno.env.get('COPILOT_DIRECTLINE_SECRET');
    if (!directLineSecret) {
      return new Response(JSON.stringify({ error: 'Missing COPILOT_DIRECTLINE_SECRET' }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const { action, conversationId, message, token, watermark: clientWatermark } = await req.json();

    // Action: start a new conversation
    if (action === 'start') {
      const token = await getDirectLineToken(directLineSecret);
      console.log('DirectLine token obtained, starting conversation...');

      const response = await fetch(`${DIRECTLINE_URL}/conversations`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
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
      console.log('Conversation started:', data.conversationId);

      return new Response(JSON.stringify({
        success: true,
        conversationId: data.conversationId,
        token: data.token,
      }), {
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

      // Use conversation token if available (preserves auth context), fallback to secret
      const authToken = token || directLineSecret;

      const sendResponse = await fetch(
        `${DIRECTLINE_URL}/conversations/${conversationId}/activities`,
        {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${authToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            type: 'message',
            from: { id: 'user' },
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

      const sendData = await sendResponse.json();
      console.log('Message sent, activity id:', sendData.id);

      // Poll for bot response
      let botResponse = null;
      let oauthSignInUrl: string | null = null;
      let requiresAuth = false;
      let watermark: string | undefined = clientWatermark || undefined;
      let attempts = 0;
      const maxAttempts = 60; // Increased for OAuth validation flows

      while (attempts < maxAttempts) {
        await new Promise((resolve) => setTimeout(resolve, 1000));
        attempts++;

        const activitiesUrl = watermark
          ? `${DIRECTLINE_URL}/conversations/${conversationId}/activities?watermark=${watermark}`
          : `${DIRECTLINE_URL}/conversations/${conversationId}/activities`;

        const activitiesResponse = await fetch(activitiesUrl, {
          method: 'GET',
          headers: {
            'Authorization': `Bearer ${authToken}`,
          },
        });

        if (!activitiesResponse.ok) {
          continue;
        }

        const activitiesData = await activitiesResponse.json();
        watermark = activitiesData.watermark;
        const activities = activitiesData.activities || [];

        // Find bot messages (not from 'user')
        const botMessages = activities.filter(
          (a: any) => a.type === 'message' && a.from?.id !== 'user'
        );

        // Also check for event/invoke activities with OAuth
        const oauthEvents = activities.filter(
          (a: any) => (a.type === 'event' || a.type === 'invoke') && a.from?.id !== 'user'
        );

        if (oauthEvents.length > 0) {
          console.log('OAuth events found:', JSON.stringify(oauthEvents.map((e: any) => ({ type: e.type, name: e.name, value: e.value }))));
        }

        if (botMessages.length > 0) {
          const latestBot = botMessages[botMessages.length - 1];

          // Log all attachments for debugging
          if (latestBot.attachments?.length > 0) {
            console.log('Bot attachments:', JSON.stringify(latestBot.attachments.map((a: any) => ({
              contentType: a.contentType,
              hasContent: !!a.content,
              contentKeys: a.content ? Object.keys(a.content) : [],
              buttons: a.content?.buttons?.map((b: any) => ({ type: b.type, title: b.title, hasValue: !!b.value })),
            }))));

            // Check for OAuth card FIRST (before using text)
            for (const attachment of latestBot.attachments) {
              if (
                attachment.contentType === 'application/vnd.microsoft.card.oauth' ||
                attachment.contentType === 'application/vnd.microsoft.card.signin'
              ) {
                requiresAuth = true;
                // Extract sign-in URL from buttons
                const buttons = attachment.content?.buttons || [];
                for (const btn of buttons) {
                  if (btn.type === 'signin' || btn.type === 'openUrl') {
                    oauthSignInUrl = btn.value;
                    break;
                  }
                }
                // Also check direct content properties
                if (!oauthSignInUrl && attachment.content?.tokenExchangeResource?.uri) {
                  oauthSignInUrl = attachment.content.tokenExchangeResource.uri;
                }
                if (!oauthSignInUrl && attachment.content?.connectionName) {
                  console.log('OAuth connectionName:', attachment.content.connectionName);
                }
                botResponse = latestBot.text || 'Authentication required. Please sign in to continue.';
                break;
              }
            }
          }

          // If OAuth was detected, break immediately
          if (requiresAuth) {
            break;
          }

          // Normal text response
          botResponse = latestBot.text || '';

          // Check for adaptive card content if no text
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

      // Return with OAuth info if authentication is required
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
