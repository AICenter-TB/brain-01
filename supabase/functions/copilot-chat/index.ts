import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version, x-opaque-token, x-csrf-token',
};

// Copilot Studio Direct Engine endpoint (authenticated, Dataverse-backed)
const DIRECT_CONNECT_URL = "https://default30b58c23bd3c497fa30d936294222a.50.environment.api.powerplatform.com/copilotstudio/dataverse-backed/authenticated/bots/copilots_header_159e6/conversations?api-version=2022-03-01-preview";

/**
 * Acquires an OAuth2 access token from Microsoft Entra ID
 * using client credentials flow with the Power Platform scope.
 */
async function acquireEntraToken(): Promise<string> {
  const tenantId = Deno.env.get('SHAREPOINT_TENANT_ID');
  const clientId = Deno.env.get('SHAREPOINT_CLIENT_ID');
  const clientSecret = Deno.env.get('SHAREPOINT_CLIENT_SECRET');

  if (!tenantId || !clientId || !clientSecret) {
    throw new Error('Missing Entra ID credentials (SHAREPOINT_TENANT_ID, SHAREPOINT_CLIENT_ID, SHAREPOINT_CLIENT_SECRET)');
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
    console.error('Entra token acquisition failed:', response.status, errorText);
    throw new Error(`Token acquisition failed: ${response.status} - ${errorText}`);
  }

  const data = await response.json();
  console.log('Entra token acquired successfully');
  return data.access_token;
}

/**
 * Starts a new conversation with the Copilot Studio agent.
 * Returns the conversationId for subsequent messages.
 */
async function startConversation(token: string): Promise<{ conversationId: string; activities: any[] }> {
  console.log('Starting Copilot Studio conversation...');

  const response = await fetch(DIRECT_CONNECT_URL, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      emitStartConversationEvent: true,
    }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    console.error('Start conversation failed:', response.status, errorText);
    throw new Error(`Failed to start conversation: ${response.status} - ${errorText}`);
  }

  const data = await response.json();
  console.log('Conversation started:', JSON.stringify(data).substring(0, 500));

  // Extract conversationId and any initial activities/messages
  const conversationId = data.conversationId || data.id;
  const activities = data.activities || [];

  return { conversationId, activities };
}

/**
 * Sends a message to an existing conversation and retrieves the response.
 */
async function sendMessage(token: string, conversationId: string, message: string, userId: string): Promise<any[]> {
  // Build the activities endpoint for the conversation
  const activitiesUrl = `https://default30b58c23bd3c497fa30d936294222a.50.environment.api.powerplatform.com/copilotstudio/dataverse-backed/authenticated/bots/copilots_header_159e6/conversations/${conversationId}/activities?api-version=2022-03-01-preview`;

  console.log('Sending message to conversation:', conversationId);

  const activity = {
    type: 'message',
    text: message,
    from: {
      id: userId || 'user1',
      name: userId || 'User',
    },
  };

  const response = await fetch(activitiesUrl, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(activity),
  });

  if (!response.ok) {
    const errorText = await response.text();
    console.error('Send message failed:', response.status, errorText);
    throw new Error(`Failed to send message: ${response.status} - ${errorText}`);
  }

  const data = await response.json();
  console.log('Message response:', JSON.stringify(data).substring(0, 500));

  // The Direct Engine protocol returns activities directly in the response
  const activities = data.activities || (Array.isArray(data) ? data : [data]);
  return activities;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const { action, conversationId, message, userId } = await req.json();

    // Action: start-conversation - Acquire token + start conversation
    if (action === 'start-conversation') {
      const token = await acquireEntraToken();
      const result = await startConversation(token);

      // Extract greeting messages from initial activities
      const botMessages = result.activities
        .filter((a: any) => a.type === 'message')
        .map((a: any) => a.text || '')
        .filter((t: string) => t.length > 0);

      return new Response(JSON.stringify({
        success: true,
        conversationId: result.conversationId,
        token: token, // Return token for subsequent calls
        greeting: botMessages,
      }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Action: send-message - Send a message and get the bot's response
    if (action === 'send-message') {
      if (!conversationId || !message) {
        return new Response(JSON.stringify({ error: 'conversationId and message are required' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      // Acquire a fresh token for each request (tokens are short-lived)
      const token = await acquireEntraToken();
      const activities = await sendMessage(token, conversationId, message, userId || 'user1');

      // Extract bot text responses
      const botResponses = activities
        .filter((a: any) => a.type === 'message' && a.from?.role !== 'user')
        .map((a: any) => ({
          text: a.text || '',
          type: a.type,
          attachments: a.attachments || [],
        }));

      return new Response(JSON.stringify({
        success: true,
        responses: botResponses,
        rawActivities: activities,
      }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    return new Response(JSON.stringify({
      error: 'Invalid action. Use: start-conversation, send-message',
    }), {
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
