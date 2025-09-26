import "https://deno.land/x/xhr@0.1.0/mod.ts";
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const openAIApiKey = Deno.env.get('OPENAI_API_KEY');
    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

    if (!openAIApiKey || !supabaseUrl || !supabaseServiceKey) {
      throw new Error('Chaves de API necessárias não configuradas');
    }

    const supabase = createClient(supabaseUrl, supabaseServiceKey);
    
    const { 
      agent_id, 
      project_id, 
      user_message, 
      documents_context, 
      chat_history = [],
      generate_result = false,
      save_document = false
    } = await req.json();

    console.log('Gerando resposta do agente:', { agent_id, project_id, user_message });

    // Buscar dados do agente
    const { data: agentData, error: agentError } = await supabase
      .from('agents')
      .select('*')
      .eq('id', agent_id)
      .single();

    if (agentError) {
      console.error('Erro ao buscar agente:', agentError);
      throw new Error('Agente não encontrado');
    }

    // Buscar dados do projeto
    const { data: projectData, error: projectError } = await supabase
      .from('projects')
      .select('*')
      .eq('id', project_id)
      .single();

    if (projectError) {
      console.error('Erro ao buscar projeto:', projectError);
      throw new Error('Projeto não encontrado');
    }

    // Construir contexto do chat
    const chatContext = chat_history.map((msg: any) => 
      `${msg.role === 'user' ? 'Usuário' : 'Assistente'}: ${msg.content}`
    ).join('\n');

    // Construir prompt para o agente
    const systemPrompt = `Você é ${agentData.name}, um agente especializado em ${agentData.category}.
    
Descrição: ${agentData.description || 'Agente especializado'}
Capacidades: ${agentData.capabilities?.join(', ') || 'Análise e consultoria'}

Contexto do Projeto:
- Nome: ${projectData.nome}
- Cliente: ${projectData.cliente || 'Não especificado'}
- Tipo: ${projectData.tipo_projeto || 'Não especificado'}
- Descrição: ${projectData.descricao || 'Não especificada'}

Documentos do Projeto:
${documents_context || 'Nenhum documento disponível'}

${chatContext ? `Histórico da Conversa:
${chatContext}` : ''}

${generate_result ? 
  'Gere um resultado detalhado e útil baseado nos documentos do projeto, focando na sua área de especialização.' :
  'Responda de forma útil e profissional, usando o contexto dos documentos do projeto quando relevante.'
}

Responda sempre em português brasileiro.`;

    const userPrompt = generate_result ? 
      'Gere um novo resultado baseado nos documentos do projeto e na sua especialização.' :
      user_message;

    // Fazer chamada para a API da OpenAI
    console.log('Fazendo chamada para OpenAI...');
    
    const openAIResponse = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${openAIApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'gpt-4o-mini',
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt }
        ],
        max_tokens: 2000,
        temperature: 0.7,
      }),
    });

    if (!openAIResponse.ok) {
      const errorText = await openAIResponse.text();
      console.error('Erro da OpenAI:', errorText);
      throw new Error(`Erro da OpenAI: ${openAIResponse.status}`);
    }

    const openAIData = await openAIResponse.json();
    const responseContent = openAIData.choices[0].message.content;

    console.log('Resposta gerada com sucesso');

    // Salvar a resposta na base de dados
    const { data: savedResponse, error: saveError } = await supabase
      .from('agent_responses')
      .insert({
        agent_id: agent_id,
        project_id: project_id,
        response_content: responseContent,
        status: 'generated',
        metadata: {
          user_message: generate_result ? null : user_message,
          generated_via_chat: true,
          is_result: generate_result,
          documents_count: documents_context ? documents_context.split('[').length - 1 : 0
        }
      })
      .select()
      .single();

    if (saveError) {
      console.error('Erro ao salvar resposta:', saveError);
      throw saveError;
    }

    console.log('Resposta salva com sucesso:', savedResponse.id);

    // Generate document if save_document is requested
    if (save_document && savedResponse) {
      console.log('Gerando documento...');
      
      try {
        // Create document content
        const documentContent = `${agentData.name} - Relatório de Análise

Gerado em: ${new Date().toLocaleDateString('pt-BR')}
Projeto: ${projectData.nome}
Cliente: ${projectData.cliente || 'Não especificado'}

=====================================

${responseContent}

=====================================

Gerado por ${agentData.name} (${agentData.category})
`;
        
        // Convert to Uint8Array
        const encoder = new TextEncoder();
        const data = encoder.encode(documentContent);
        
        // Generate filename
        const timestamp = new Date().toISOString().split('T')[0];
        const filename = `${agentData.name.toLowerCase().replace(/\s+/g, '-')}-analysis-${timestamp}.txt`;
        
        console.log('Fazendo upload do documento:', filename);
        
        // Upload to storage
        const { data: uploadData, error: uploadError } = await supabase.storage
          .from('agent-documents')
          .upload(filename, data, {
            contentType: 'text/plain',
            upsert: true
          });

        if (uploadError) {
          console.error('Erro no upload:', uploadError);
        } else {
          console.log('Documento uploaded com sucesso:', filename);
          
          // Get public URL
          const { data: { publicUrl } } = supabase.storage
            .from('agent-documents')
            .getPublicUrl(filename);
          
          console.log('URL público gerado:', publicUrl);
          
          // Save document record
          const { data: docData, error: docError } = await supabase
            .from('agent_documents')
            .insert({
              project_id: project_id,
              agent_id: agent_id,
              agent_response_id: savedResponse.id,
              document_type: 'txt',
              title: `${agentData.name} - Análise`,
              content: documentContent,
              file_url: publicUrl,
              metadata: {
                agent_name: agentData.name,
                generated_at: new Date().toISOString(),
                content_preview: responseContent.substring(0, 500)
              }
            })
            .select()
            .single();
            
          if (docError) {
            console.error('Erro na base de dados:', docError);
          } else {
            console.log('Registro do documento salvo:', docData.id);
          }
        }
      } catch (error) {
        console.error('Erro ao gerar documento:', error);
      }
    }

    return new Response(JSON.stringify({
      success: true,
      response_content: responseContent,
      response_id: savedResponse.id
    }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });

  } catch (error: any) {
    console.error('Erro na função de chat:', error);
    
    return new Response(JSON.stringify({
      success: false,
      error: error.message || 'Erro interno do servidor'
    }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});