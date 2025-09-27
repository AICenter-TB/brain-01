import "https://deno.land/x/xhr@0.1.0/mod.ts";
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.39.7';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const openAIApiKey = Deno.env.get('OPENAI_API_KEY');
const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

serve(async (req) => {
  // Handle CORS preflight requests
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    if (!openAIApiKey) {
      throw new Error('OpenAI API key not configured');
    }

    const { agentId, agentName, agentDescription, agentCategory } = await req.json();

    if (!agentId || !agentName) {
      throw new Error('Agent ID and name are required');
    }

    console.log(`Generating icon for agent: ${agentName}`);

    // Create the prompt for generating the agent icon
    const iconPrompt = `Create a modern, minimalist icon for an AI agent named "${agentName}". 
    Category: ${agentCategory || 'General'}
    Description: ${agentDescription || 'AI Assistant'}
    
    Style requirements:
    - Clean, geometric design with soft pastel colors
    - Technology-inspired elements (circuits, neural networks, digital patterns)
    - Professional and approachable appearance
    - Simple iconography suitable for UI/UX
    - Pastel color palette: soft blues, gentle purples, warm pinks, mint greens
    - Modern flat design or subtle gradients
    - Square format, centered composition
    - No text or letters in the icon
    
    The icon should represent the agent's purpose while maintaining a cohesive technological aesthetic with pastel tones.`;

    // Generate image using OpenAI DALL-E 3 (more stable than gpt-image-1)
    const imageResponse = await fetch('https://api.openai.com/v1/images/generations', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${openAIApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'dall-e-3',
        prompt: iconPrompt,
        n: 1,
        size: '1024x1024',
        quality: 'standard',
        style: 'vivid'
      }),
    });

    if (!imageResponse.ok) {
      const errorData = await imageResponse.text();
      console.error('OpenAI API error:', errorData);
      throw new Error(`OpenAI API error: ${imageResponse.status}`);
    }

    const imageData = await imageResponse.json();
    
    if (!imageData.data || !imageData.data[0]) {
      throw new Error('No image data received from OpenAI');
    }
    
    const imageUrl = imageData.data[0].url;
    
    console.log('Image generated successfully');

    // Download the image from OpenAI URL
    const imageDownloadResponse = await fetch(imageUrl);
    if (!imageDownloadResponse.ok) {
      throw new Error(`Failed to download image: ${imageDownloadResponse.status}`);
    }
    
    const imageBlob = await imageDownloadResponse.arrayBuffer();
    const fileName = `agent-icon-${agentId}-${Date.now()}.png`;
    
    // Upload to Supabase Storage
    const supabase = createClient(supabaseUrl, supabaseServiceKey);
    
    const { data: uploadData, error: uploadError } = await supabase.storage
      .from('agent-documents')
      .upload(fileName, imageBlob, {
        contentType: 'image/png',
        upsert: false
      });

    if (uploadError) {
      console.error('Storage upload error:', uploadError);
      throw new Error(`Storage upload failed: ${uploadError.message}`);
    }

    console.log('Image uploaded to storage:', uploadData.path);

    // Get the public URL
    const { data: urlData } = supabase.storage
      .from('agent-documents')
      .getPublicUrl(uploadData.path);

    const iconUrl = urlData.publicUrl;

    // Update the agent with the icon URL
    const { error: updateError } = await supabase
      .from('agents')
      .update({ icone_url: iconUrl })
      .eq('id', agentId);

    if (updateError) {
      console.error('Database update error:', updateError);
      throw new Error(`Failed to update agent: ${updateError.message}`);
    }

    console.log('Agent updated with icon URL:', iconUrl);

    return new Response(JSON.stringify({ 
      success: true, 
      iconUrl,
      message: 'Agent icon generated and saved successfully'
    }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });

  } catch (error) {
    console.error('Error in generate-agent-icon function:', error);
    return new Response(JSON.stringify({ 
      success: false, 
      error: error instanceof Error ? error.message : 'Unknown error occurred'
    }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});