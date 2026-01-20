import "https://deno.land/x/xhr@0.1.0/mod.ts";
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.56.0';
import { 
  getAllSecurityHeaders, 
  createOptionsResponse, 
  createErrorResponse,
  validateRequiredFields,
  isValidUUID,
  truncateString,
  secureLog 
} from '../_shared/security.ts'

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return createOptionsResponse()
  }

  try {
    const requestBody = await req.json()
    const { query, matchCount = 10 } = requestBody

    // Validar campos obrigatórios
    const validation = validateRequiredFields(requestBody, ['query'])
    if (!validation.valid) {
      return createErrorResponse('query é obrigatório', 400)
    }

    // Limitar tamanho da query para evitar ataques de payload grande
    const sanitizedQuery = truncateString(query, 2000)

    secureLog('Performing semantic search', { queryLength: sanitizedQuery.length, matchCount })

    const openAIApiKey = Deno.env.get('OPENAI_API_KEY');
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

    if (!openAIApiKey) {
      throw new Error('OPENAI_API_KEY not configured')
    }

    // Create embedding for the query
    const embeddingResponse = await fetch('https://api.openai.com/v1/embeddings', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${openAIApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'text-embedding-3-small',
        input: sanitizedQuery,
      }),
    });

    if (!embeddingResponse.ok) {
      const error = await embeddingResponse.json();
      secureLog('OpenAI embedding error', { status: embeddingResponse.status });
      throw new Error('Failed to create embedding');
    }

    const embeddingData = await embeddingResponse.json();
    const embedding = embeddingData.data[0].embedding;

    // Get user from auth header
    const authHeader = req.headers.get('Authorization');
    const supabase = createClient(supabaseUrl, supabaseServiceKey);
    
    let userId = null;
    if (authHeader) {
      const token = authHeader.replace('Bearer ', '');
      const { data: { user } } = await supabase.auth.getUser(token);
      userId = user?.id;
    }

    // Perform vector search using the match_documents function
    const { data: results, error: searchError } = await supabase.rpc(
      'match_documents',
      {
        query_embedding: embedding,
        match_count: Math.min(matchCount, 50), // Limitar máximo de resultados
        filter: {},
        user_id_param: userId
      }
    );

    if (searchError) {
      secureLog('Search error', { error: searchError.message });
      throw searchError;
    }

    secureLog('Search completed', { resultsCount: results?.length || 0 });

    return new Response(
      JSON.stringify({ results: results || [] }),
      { 
        headers: { ...getAllSecurityHeaders(), 'Content-Type': 'application/json' } 
      }
    );
  } catch (error) {
    secureLog('Error in semantic-search', { error: error instanceof Error ? error.message : 'Unknown' });
    return createErrorResponse(
      error instanceof Error ? error.message : 'An error occurred during semantic search',
      500
    );
  }
});