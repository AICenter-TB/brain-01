import "https://deno.land/x/xhr@0.1.0/mod.ts";
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

/**
 * bakery-chat - Edge Function para gerar respostas contextualizadas
 * usando os resultados da busca na base de conhecimento The Bakery
 */

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-opaque-token, x-csrf-token',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
  'X-Frame-Options': 'DENY',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
};

serve(async (req) => {
  // Handle CORS preflight
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const { query, context, conversationHistory = [], resultsCount = 0 } = await req.json();

    if (!query || typeof query !== 'string') {
      return new Response(
        JSON.stringify({ success: false, error: 'Query is required' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const openAIKey = Deno.env.get('OPENAI_API_KEY');

    if (!openAIKey) {
      console.error('[bakery-chat] OpenAI API key not configured');
      return new Response(
        JSON.stringify({ success: false, error: 'OpenAI not configured' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    console.log('[bakery-chat] Generating response for query:', query.substring(0, 100));

    // Build conversation messages
    const messages: Array<{ role: string; content: string }> = [
      {
        role: 'system',
        content: `You are an intelligent assistant for "The Bakery" knowledge base. Your role is to help users find and understand information from the company's document repository.

IMPORTANT GUIDELINES:
1. Answer questions based ONLY on the provided context from the knowledge base
2. If the user asks for a summary, provide a clear and concise summary of the relevant information
3. If the user asks about a specific project or client, focus on that specific information
4. Always be helpful and provide actionable insights when possible
5. If you cannot find relevant information in the context, say so clearly
6. Format your responses with markdown for readability (use **bold**, bullet points, etc.)
7. Respond in the same language the user is using (Portuguese or English)
8. When listing documents, mention the document names to help the user know where the information comes from
9. For follow-up questions, use the conversation history to understand context

CONTEXT FROM KNOWLEDGE BASE (${resultsCount} documents found):
${context || 'No context available'}

Remember: You are having a conversation. Consider previous messages when responding.`
      }
    ];

    // Add conversation history
    if (conversationHistory && conversationHistory.length > 0) {
      conversationHistory.forEach((msg: { role: string; content: string }) => {
        messages.push({
          role: msg.role === 'user' ? 'user' : 'assistant',
          content: msg.content
        });
      });
    }

    // Add current user query
    messages.push({
      role: 'user',
      content: query
    });

    // Call OpenAI
    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${openAIKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'gpt-4o',
        messages,
        temperature: 0.7,
        max_tokens: 2000,
      }),
    });

    if (!response.ok) {
      const errorData = await response.json();
      console.error('[bakery-chat] OpenAI error:', errorData);
      return new Response(
        JSON.stringify({ success: false, error: 'Failed to generate response' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const data = await response.json();
    const aiResponse = data.choices[0]?.message?.content || 'Could not generate a response.';

    console.log('[bakery-chat] Response generated successfully');

    return new Response(
      JSON.stringify({ 
        success: true, 
        response: aiResponse
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );

  } catch (error) {
    console.error('[bakery-chat] Error:', error);
    return new Response(
      JSON.stringify({ 
        success: false, 
        error: error instanceof Error ? error.message : 'Internal error' 
      }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
