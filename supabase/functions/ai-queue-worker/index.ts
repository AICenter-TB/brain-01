import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.56.0";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

// Rate limit config - OpenAI allows ~60 requests/min for most tiers
const MAX_REQUESTS_PER_MINUTE = 50; // Conservative to leave buffer
const BATCH_SIZE = 5; // Process up to 5 items per worker call

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const openAIKey = Deno.env.get('OPENAI_API_KEY');

    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    // Check current rate limit
    const currentMinute = new Date();
    currentMinute.setSeconds(0, 0);
    
    const { data: rateData } = await supabase
      .from('ai_rate_limit_tracker')
      .select('request_count')
      .eq('minute_bucket', currentMinute.toISOString())
      .single();

    const currentCount = rateData?.request_count || 0;
    const availableSlots = MAX_REQUESTS_PER_MINUTE - currentCount;

    if (availableSlots <= 0) {
      console.log('Rate limit reached, waiting for next minute');
      return new Response(
        JSON.stringify({ 
          success: true, 
          message: 'Rate limit reached, will retry next minute',
          processed: 0 
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Get pending items (prioritized)
    const itemsToProcess = Math.min(BATCH_SIZE, availableSlots);
    
    const { data: pendingItems, error: fetchError } = await supabase
      .from('ai_request_queue')
      .select('*')
      .eq('status', 'pending')
      .order('priority', { ascending: true })
      .order('created_at', { ascending: true })
      .limit(itemsToProcess);

    if (fetchError) {
      throw new Error(`Failed to fetch queue items: ${fetchError.message}`);
    }

    if (!pendingItems || pendingItems.length === 0) {
      return new Response(
        JSON.stringify({ success: true, message: 'No pending items', processed: 0 }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    console.log(`Processing ${pendingItems.length} queue items`);

    let processedCount = 0;
    const results = [];

    for (const item of pendingItems) {
      try {
        // Mark as processing
        await supabase
          .from('ai_request_queue')
          .update({ 
            status: 'processing', 
            started_at: new Date().toISOString(),
            attempts: item.attempts + 1
          })
          .eq('id', item.id);

        // Call the actual function
        const functionUrl = `${supabaseUrl}/functions/v1/${item.function_name}`;
        
        const response = await fetch(functionUrl, {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${supabaseServiceKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(item.payload),
        });

        const responseData = await response.text();
        let parsedResult;
        
        try {
          parsedResult = JSON.parse(responseData);
        } catch {
          parsedResult = { rawResponse: responseData };
        }

        if (response.ok) {
          // Success - update queue item
          await supabase
            .from('ai_request_queue')
            .update({
              status: 'completed',
              result: parsedResult,
              completed_at: new Date().toISOString(),
            })
            .eq('id', item.id);

          processedCount++;
          results.push({ id: item.id, status: 'completed' });
        } else {
          // Failed
          const shouldRetry = item.attempts < item.max_attempts;
          
          await supabase
            .from('ai_request_queue')
            .update({
              status: shouldRetry ? 'pending' : 'failed',
              error: `HTTP ${response.status}: ${responseData.substring(0, 500)}`,
            })
            .eq('id', item.id);

          results.push({ 
            id: item.id, 
            status: shouldRetry ? 'will_retry' : 'failed',
            error: response.status
          });
        }
      } catch (itemError) {
        console.error(`Error processing item ${item.id}:`, itemError);
        
        const shouldRetry = item.attempts < item.max_attempts;
        
        await supabase
          .from('ai_request_queue')
          .update({
            status: shouldRetry ? 'pending' : 'failed',
            error: itemError.message,
          })
          .eq('id', item.id);

        results.push({ 
          id: item.id, 
          status: shouldRetry ? 'will_retry' : 'failed',
          error: itemError.message
        });
      }
    }

    // Update rate limit tracker
    await supabase
      .from('ai_rate_limit_tracker')
      .upsert({
        minute_bucket: currentMinute.toISOString(),
        request_count: currentCount + processedCount,
      }, {
        onConflict: 'minute_bucket'
      });

    return new Response(
      JSON.stringify({ 
        success: true, 
        processed: processedCount,
        total: pendingItems.length,
        results 
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );

  } catch (error) {
    console.error('Worker error:', error);
    return new Response(
      JSON.stringify({ error: error.message }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
