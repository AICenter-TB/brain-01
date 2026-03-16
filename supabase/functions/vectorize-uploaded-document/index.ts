import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': 'https://brain.thebakery.com',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { document_id } = await req.json();
    console.log('Starting vectorization for document:', document_id);

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const openaiKey = Deno.env.get('OPENAI_API_KEY')!;

    const supabase = createClient(supabaseUrl, supabaseKey);

    // Buscar o documento
    const { data: doc, error: docError } = await supabase
      .from('project_uploaded_documents')
      .select('*')
      .eq('id', document_id)
      .single();

    if (docError || !doc) {
      console.error('Document not found:', docError);
      throw new Error('Document not found');
    }

    // Extrair conteúdo do arquivo
    let content = doc.content;
    
    // Se não tiver conteúdo extraído ainda, tentar extrair
    if (!content || content.trim() === '') {
      // Download do arquivo do storage
      const { data: fileData, error: downloadError } = await supabase.storage
        .from('agent-documents')
        .download(doc.file_path);

      if (downloadError) {
        console.error('Error downloading file:', downloadError);
        throw downloadError;
      }

      // Extrair texto do arquivo (dependendo do tipo)
      if (doc.file_type.includes('text') || doc.file_type.includes('json')) {
        content = await fileData.text();
      } else if (doc.file_type.includes('pdf')) {
        // Para PDFs, usar uma mensagem genérica
        content = `PDF Document: ${doc.title}`;
      } else {
        content = `File: ${doc.title} (${doc.file_type})`;
      }
    }

    // Criar embedding com OpenAI
    console.log('Creating embedding for content length:', content.length);
    const embeddingResponse = await fetch('https://api.openai.com/v1/embeddings', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${openaiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'text-embedding-3-small',
        input: content.substring(0, 8000), // Limitar tamanho
      }),
    });

    if (!embeddingResponse.ok) {
      const errorText = await embeddingResponse.text();
      console.error('OpenAI API error:', errorText);
      throw new Error(`OpenAI API error: ${embeddingResponse.status}`);
    }

    const embeddingData = await embeddingResponse.json();
    const embedding = embeddingData.data[0].embedding;

    // Atualizar documento com embedding e conteúdo extraído
    const { error: updateError } = await supabase
      .from('project_uploaded_documents')
      .update({
        embedding: embedding,
        content: content,
        updated_at: new Date().toISOString(),
      })
      .eq('id', document_id);

    if (updateError) {
      console.error('Error updating document:', updateError);
      throw updateError;
    }

    console.log('Document vectorized successfully');

    return new Response(
      JSON.stringify({ 
        success: true, 
        document_id,
        message: 'Document vectorized successfully'
      }),
      { 
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 200 
      }
    );
  } catch (error) {
    console.error('Error in vectorize-uploaded-document:', error);
    return new Response(
      JSON.stringify({ 
        success: false, 
        error: error instanceof Error ? error.message : 'Unknown error'
      }),
      { 
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 500 
      }
    );
  }
});
