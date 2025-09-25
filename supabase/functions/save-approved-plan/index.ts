import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  // Handle CORS preflight requests
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    );

    const { session_id, user_id, content, title, type, status, briefing_data } = await req.json();

    console.log('Received data from N8N:', { session_id, user_id, title, type, status });

    // Validate required fields
    if (!session_id || !user_id || !content || !title) {
      console.error('Missing required fields:', { session_id, user_id, content: !!content, title });
      return new Response(
        JSON.stringify({ error: 'Missing required fields: session_id, user_id, content, title' }),
        { 
          status: 400, 
          headers: { ...corsHeaders, 'Content-Type': 'application/json' } 
        }
      );
    }

    // Save the approved plan to database
    const { data, error } = await supabase
      .from('marketing_plans')
      .insert({
        session_id,
        user_id,
        title,
        content,
        type: type || 'marketing',
        status: status || 'approved',
        briefing_data
      })
      .select()
      .single();

    if (error) {
      console.error('Database error:', error);
      return new Response(
        JSON.stringify({ error: 'Failed to save marketing plan', details: error.message }),
        { 
          status: 500, 
          headers: { ...corsHeaders, 'Content-Type': 'application/json' } 
        }
      );
    }

    console.log('Marketing plan saved successfully:', data.id);

    return new Response(
      JSON.stringify({ 
        success: true, 
        message: 'Marketing plan saved successfully',
        plan_id: data.id 
      }),
      { 
        headers: { ...corsHeaders, 'Content-Type': 'application/json' } 
      }
    );

  } catch (error) {
    console.error('Error in save-approved-plan function:', error);
    return new Response(
      JSON.stringify({ error: 'Internal server error', details: error instanceof Error ? error.message : 'Unknown error' }),
      { 
        status: 500, 
        headers: { ...corsHeaders, 'Content-Type': 'application/json' } 
      }
    );
  }
});