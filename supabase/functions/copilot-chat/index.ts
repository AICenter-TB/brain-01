import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version, x-opaque-token, x-csrf-token',
};

const TOKEN_ENDPOINT = "https://default30b58c23bd3c497fa30d936294222a.50.environment.api.powerplatform.com/powervirtualagents/botsbyschema/copilots_header_159e6/directline/token?api-version=2022-03-01-preview";
const DIRECTLINE_BASE = "https://directline.botframework.com/v3/directline";

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const { action, conversationId, token, message, userId } = await req.json();
    const directLineSecret = Deno.env.get('COPILOT_DIRECTLINE_SECRET');

    if (!directLineSecret) {
      console.error('COPILOT_DIRECTLINE_SECRET not configured');
      return new Response(JSON.stringify({ error: 'Direct Line secret not configured' }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Action: get-token - Generate a Direct Line token
    if (action === 'get-token') {
      console.log('Generating Direct Line token...');
      const tokenRes = await fetch(TOKEN_ENDPOINT, {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${directLineSecret}`,
        },
      });

      if (!tokenRes.ok) {
        const errorText = await tokenRes.text();
        console.error('Token generation failed:', tokenRes.status, errorText);
        return new Response(JSON.stringify({ error: `Token generation failed: ${tokenRes.status}`, details: errorText }), {
          status: tokenRes.status,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const tokenData = await tokenRes.json();
      console.log('Token generated successfully');
      return new Response(JSON.stringify({ success: true, token: tokenData.token }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Action: start-conversation - Start a new Direct Line conversation
    if (action === 'start-conversation') {
      if (!token) {
        return new Response(JSON.stringify({ error: 'Token is required' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      console.log('Starting Direct Line conversation...');
      const convRes = await fetch(`${DIRECTLINE_BASE}/conversations`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });

      if (!convRes.ok) {
        const errorText = await convRes.text();
        console.error('Conversation start failed:', convRes.status, errorText);
        return new Response(JSON.stringify({ error: `Failed to start conversation: ${convRes.status}`, details: errorText }), {
          status: convRes.status,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const convData = await convRes.json();
      console.log('Conversation started:', convData.conversationId);
      return new Response(JSON.stringify({ success: true, conversationId: convData.conversationId }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Action: send-message - Send a message to the agent
    if (action === 'send-message') {
      if (!token || !conversationId || !message) {
        return new Response(JSON.stringify({ error: 'Token, conversationId and message are required' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      console.log('Sending message to conversation:', conversationId);
      const msgRes = await fetch(`${DIRECTLINE_BASE}/conversations/${conversationId}/activities`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          type: 'message',
          from: { id: userId || 'user1' },
          text: message,
        }),
      });

      if (!msgRes.ok) {
        const errorText = await msgRes.text();
        console.error('Send message failed:', msgRes.status, errorText);
        return new Response(JSON.stringify({ error: `Failed to send message: ${msgRes.status}`, details: errorText }), {
          status: msgRes.status,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const msgData = await msgRes.json();
      console.log('Message sent, id:', msgData.id);
      return new Response(JSON.stringify({ success: true, id: msgData.id }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Action: get-messages - Get messages from the conversation
    if (action === 'get-messages') {
      if (!token || !conversationId) {
        return new Response(JSON.stringify({ error: 'Token and conversationId are required' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      console.log('Getting messages from conversation:', conversationId);
      const activitiesRes = await fetch(`${DIRECTLINE_BASE}/conversations/${conversationId}/activities`, {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });

      if (!activitiesRes.ok) {
        const errorText = await activitiesRes.text();
        console.error('Get messages failed:', activitiesRes.status, errorText);
        return new Response(JSON.stringify({ error: `Failed to get messages: ${activitiesRes.status}`, details: errorText }), {
          status: activitiesRes.status,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const activitiesData = await activitiesRes.json();
      console.log('Activities retrieved:', activitiesData.activities?.length || 0);
      return new Response(JSON.stringify({ success: true, activities: activitiesData.activities || [] }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    return new Response(JSON.stringify({ error: 'Invalid action. Use: get-token, start-conversation, send-message, get-messages' }), {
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
