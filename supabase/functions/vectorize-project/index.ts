import "https://deno.land/x/xhr@0.1.0/mod.ts";
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.56.0';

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
    console.log('Vectorize project function called');
    
    const openAIApiKey = Deno.env.get('OPENAI_API_KEY');
    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    
    if (!openAIApiKey) {
      throw new Error('OPENAI_API_KEY não configurada');
    }
    
    if (!supabaseUrl || !supabaseKey) {
      throw new Error('Credenciais Supabase não configuradas');
    }

    const supabase = createClient(supabaseUrl, supabaseKey);
    
    const { project_id } = await req.json();
    console.log('Processing project_id:', project_id);
    
    if (!project_id) {
      throw new Error('project_id é obrigatório');
    }

    // Buscar dados completos do projeto
    const { data: projectData, error: projectError } = await supabase
      .from('project_complete_view')
      .select('*')
      .eq('project_id', project_id)
      .single();

    if (projectError) {
      console.error('Erro ao buscar projeto:', projectError);
      throw new Error('Projeto não encontrado');
    }

    console.log('Project data retrieved:', projectData.project_name);

    // Preparar conteúdo resumido para vetorização (evitar limite de tokens)
    const summarizeArray = (arr: any[], maxItems = 3) => {
      if (!arr || arr.length === 0) return 'Não especificado';
      if (arr.length <= maxItems) return JSON.stringify(arr);
      return JSON.stringify(arr.slice(0, maxItems)) + ` (e mais ${arr.length - maxItems} itens)`;
    };

    const projectContent = `
      Projeto: ${projectData.project_name}
      Cliente: ${projectData.client || 'Não especificado'}
      Tipo: ${projectData.project_type || 'Não especificado'}
      Descrição: ${projectData.description?.substring(0, 200) || 'Não especificado'}
      Status: ${projectData.status}
      
      Áreas de Escopo: ${summarizeArray(projectData.scope_areas, 3)}
      
      Objetivos: ${summarizeArray(projectData.objectives, 3)}
      
      Prioridades: ${summarizeArray(projectData.priorities, 3)}
      
      Equipe: ${summarizeArray(projectData.team_members, 5)}
      
      Etapas: ${summarizeArray(projectData.stages, 4)}
      
      Preferências: ${projectData.preferences ? JSON.stringify(projectData.preferences).substring(0, 300) : 'Não especificado'}
    `;

    console.log('Content prepared for embedding, length:', projectContent.length);

    // Criar embedding usando OpenAI
    const embeddingResponse = await fetch('https://api.openai.com/v1/embeddings', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${openAIApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'text-embedding-3-small',
        input: projectContent,
        encoding_format: 'float',
      }),
    });

    if (!embeddingResponse.ok) {
      const errorText = await embeddingResponse.text();
      console.error('OpenAI API error:', errorText);
      throw new Error(`Erro na API OpenAI: ${embeddingResponse.status} - ${errorText}`);
    }

    const embeddingData = await embeddingResponse.json();
    console.log('Embedding created successfully');

    if (!embeddingData.data || !embeddingData.data[0] || !embeddingData.data[0].embedding) {
      throw new Error('Resposta inválida da API OpenAI');
    }

    const embedding = embeddingData.data[0].embedding;

    // Preparar metadata
    const metadata = {
      project_name: projectData.project_name,
      client: projectData.client,
      project_type: projectData.project_type,
      status: projectData.status,
      created_at: projectData.created_at,
      updated_at: projectData.updated_at,
      owner_id: projectData.owner_id
    };

    // Verificar se já existe um documento para este projeto
    const { data: existingDoc, error: checkError } = await supabase
      .from('documents')
      .select('id')
      .eq('project_id', project_id)
      .eq('document_type', 'project')
      .maybeSingle();

    if (checkError) {
      console.error('Erro ao verificar documento existente:', checkError);
    }

    let result;
    if (existingDoc) {
      // Atualizar documento existente
      console.log('Updating existing document:', existingDoc.id);
      const { data, error } = await supabase
        .from('documents')
        .update({
          content: projectContent,
          metadata: metadata,
          embedding: embedding,
          updated_at: new Date().toISOString()
        })
        .eq('id', existingDoc.id)
        .select();

      if (error) {
        console.error('Erro ao atualizar documento:', error);
        throw error;
      }
      result = data;
    } else {
      // Inserir novo documento
      console.log('Creating new document');
      const { data, error } = await supabase
        .from('documents')
        .insert({
          content: projectContent,
          metadata: metadata,
          embedding: embedding,
          project_id: project_id,
          document_type: 'project'
        })
        .select();

      if (error) {
        console.error('Erro ao inserir documento:', error);
        throw error;
      }
      result = data;
    }

    console.log('Document saved successfully:', result[0]?.id);

    return new Response(JSON.stringify({ 
      success: true, 
      document_id: result[0]?.id,
      message: 'Projeto vetorizado com sucesso!'
    }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });

  } catch (error) {
    console.error('Error in vectorize-project function:', error);
    return new Response(JSON.stringify({ 
      error: error instanceof Error ? error.message : 'Unknown error',
      success: false
    }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});