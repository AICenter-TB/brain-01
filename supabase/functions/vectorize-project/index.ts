import "https://deno.land/x/xhr@0.1.0/mod.ts";
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.56.0';
import { 
  getAllSecurityHeaders, 
  createOptionsResponse, 
  createErrorResponse,
  validateRequiredFields,
  isValidUUID,
  secureLog 
} from '../_shared/security.ts'

serve(async (req) => {
  // Handle CORS preflight requests
  if (req.method === 'OPTIONS') {
    return createOptionsResponse()
  }

  try {
    const requestBody = await req.json()
    const { project_id } = requestBody

    // Validar campos obrigatórios
    const validation = validateRequiredFields(requestBody, ['project_id'])
    if (!validation.valid) {
      return createErrorResponse('project_id é obrigatório', 400)
    }

    // Validar formato UUID
    if (!isValidUUID(project_id)) {
      return createErrorResponse('Formato de project_id inválido', 400)
    }

    secureLog('Vectorize project function called', { project_id })
    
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

    // Buscar dados completos do projeto
    const { data: projectData, error: projectError } = await supabase
      .from('project_complete_view')
      .select('*')
      .eq('project_id', project_id)
      .single();

    if (projectError) {
      secureLog('Erro ao buscar projeto', { error: projectError.message });
      throw new Error('Projeto não encontrado');
    }

    secureLog('Project data retrieved', { projectName: projectData.project_name });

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

    secureLog('Content prepared for embedding', { contentLength: projectContent.length });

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
      secureLog('OpenAI API error', { status: embeddingResponse.status });
      throw new Error(`Erro na API OpenAI: ${embeddingResponse.status}`);
    }

    const embeddingData = await embeddingResponse.json();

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
      secureLog('Erro ao verificar documento existente', { error: checkError.message });
    }

    let result;
    if (existingDoc) {
      // Atualizar documento existente
      secureLog('Updating existing document', { documentId: existingDoc.id });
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
        secureLog('Erro ao atualizar documento', { error: error.message });
        throw error;
      }
      result = data;
    } else {
      // Inserir novo documento
      secureLog('Creating new document');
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
        secureLog('Erro ao inserir documento', { error: error.message });
        throw error;
      }
      result = data;
    }

    secureLog('Document saved successfully', { documentId: result[0]?.id });

    return new Response(JSON.stringify({ 
      success: true, 
      document_id: result[0]?.id,
      message: 'Projeto vetorizado com sucesso!'
    }), {
      headers: { ...getAllSecurityHeaders(), 'Content-Type': 'application/json' },
    });

  } catch (error) {
    secureLog('Error in vectorize-project', { error: error instanceof Error ? error.message : 'Unknown' });
    return createErrorResponse(
      error instanceof Error ? error.message : 'Unknown error',
      500
    );
  }
});