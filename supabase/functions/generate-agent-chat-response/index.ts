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
      throw new Error('Required API keys not configured');
    }

    const supabase = createClient(supabaseUrl, supabaseServiceKey);
    
    const { 
      agent_id, 
      project_id, 
      user_message, 
      document_context = [], 
      chat_history = [],
      include_project_vectorization = true,
      use_agent_prompt = true,
      use_chat_context = false,
      save_as_document = false,
      selected_documents = []
    } = await req.json();

    console.log('Generating agent response:', { agent_id, project_id, user_message });

    // Fetch agent data
    const { data: agentData, error: agentError } = await supabase
      .from('agents')
      .select('*')
      .eq('id', agent_id)
      .single();

    if (agentError) {
      console.error('Error fetching agent:', agentError);
      throw new Error('Agent not found');
    }

    // Fetch project data
    const { data: projectData, error: projectError } = await supabase
      .from('projects')
      .select('*')
      .eq('id', project_id)
      .single();

    if (projectError) {
      console.error('Error fetching project:', projectError);
      throw new Error('Project not found');
    }

    // Build system prompt - start with agent info only if use_agent_prompt is true
    let systemPrompt = '';
    
    if (use_agent_prompt) {
      systemPrompt = `You are ${agentData.name}, ${agentData.description}.

${agentData.prompt || ''}`;
    } else {
      systemPrompt = 'You are a helpful AI assistant.';
    }

    const hasDocuments = document_context.length > 0;
    const hasProjectVectorization = include_project_vectorization;

    // SCENARIO 1: No flags (no vectorization, no documents)
    // Agent interacts only with agent prompt (if enabled) - already set above
    
    // SCENARIO 2: Include Project flag enabled (no documents)
    if (hasProjectVectorization && !hasDocuments) {
      systemPrompt += `

PROJECT CONTEXT:
You are working on the project: ${projectData.nome}
Project description: ${projectData.descricao || 'No description available'}
Client: ${projectData.cliente || 'Not specified'}
Type: ${projectData.tipo_projeto || 'Not specified'}`;

      // Get project vectorized data
      const { data: projectVectors, error: vectorError } = await supabase
        .from('documents')
        .select('content')
        .eq('project_id', project_id)
        .eq('document_type', 'project')
        .limit(5);

      if (!vectorError && projectVectors && projectVectors.length > 0) {
        const projectContext = projectVectors.map(v => v.content).join('\n\n');
        systemPrompt += `\n\nPROJECT VECTORIZED DATA:\n${projectContext}`;
      }

      systemPrompt += '\n\nAnalyze the project and provide insights based on the project context and vectorized data.';
    }
    
    // SCENARIO 3 & 4: Documents selected
    if (hasDocuments) {
      systemPrompt += '\n\nSELECTED DOCUMENTS CONTEXT:';
      systemPrompt += '\n\nThe following documents have been selected for context:';
      
      document_context.forEach((doc: any, index: number) => {
        const docContent = doc.content || 'No content available';
        systemPrompt += `\n\nDocument ${index + 1} - "${doc.title}" (${doc.type || 'unknown type'}):\n${docContent.substring(0, 3000)}`;
      });

      // SCENARIO 3: Document + Project Vectorization
      if (hasProjectVectorization) {
        // Get project vectorized data
        const { data: projectVectors, error: vectorError } = await supabase
          .from('documents')
          .select('content')
          .eq('project_id', project_id)
          .eq('document_type', 'project')
          .limit(5);

        if (!vectorError && projectVectors && projectVectors.length > 0) {
          const projectContext = projectVectors.map(v => v.content).join('\n\n');
          systemPrompt += `\n\nPROJECT VECTORIZED DATA:\n${projectContext}`;
        }

        systemPrompt += '\n\nAnalyze the selected documents in the context of the project vectorization. Build a comprehensive knowledge base combining document insights with project data.';
      } 
      // SCENARIO 4: Document only (no vectorization)
      else {
        systemPrompt += '\n\nAnalyze the selected documents and build a knowledge base from the document content only.';
      }
    }

    // Add chat history if use_chat_context is true
    if (use_chat_context && chat_history.length > 0) {
      systemPrompt += '\n\nCONVERSATION HISTORY:\n';
      systemPrompt += 'Consider the full context of this conversation when responding:\n';
      chat_history.forEach((msg: any) => {
        systemPrompt += `\n${msg.role === 'user' ? 'User' : 'Assistant'}: ${msg.content}`;
      });
      systemPrompt += '\n\nBased on the entire conversation history above, provide a contextual response.';
    }

    // Add specific instructions based on request type
    if (save_as_document) {
      systemPrompt += '\n\nGenerate a complete and detailed document based on the selected documents and previous conversations. The result should be professional, well-structured, and include relevant analyses and recommendations. Format it as a comprehensive report.';
    } else {
      systemPrompt += '\n\nRespond clearly, concisely, and helpfully, considering the context provided. Reference the selected documents when relevant.';
    }

    // Make call to OpenAI
    console.log('Making call to OpenAI...');
    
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
          { role: 'user', content: user_message }
        ],
        max_tokens: 2000,
        temperature: 0.7,
      }),
    });

    if (!openAIResponse.ok) {
      const errorText = await openAIResponse.text();
      console.error('OpenAI error:', errorText);
      throw new Error(`OpenAI API error: ${openAIResponse.status}`);
    }

    const openAIData = await openAIResponse.json();
    const responseContent = openAIData.choices[0].message.content;

    console.log('Response generated successfully');

    // If save_as_document is true, save as a new document
    if (save_as_document) {
      console.log('Saving as document...');
      
      const { data: document, error: docError } = await supabase
        .from('agent_documents')
        .insert({
          project_id: projectData.id,
          agent_id: agentData.id,
          title: `${agentData.name} - Document ${new Date().toLocaleDateString()}`,
          content: responseContent,
          document_type: 'report',
          status: 'generated',
          metadata: {
            generated_from: 'chat',
            selected_documents: selected_documents
          }
        })
        .select()
        .single();

      if (docError) {
        console.error('Error saving document:', docError);
        throw docError;
      }

      console.log('Document saved:', document.id);

      // Find stages linked to this agent through the stages table
      console.log('Looking for stages linked to agent ID:', agentData.id);
      
      // First, get all stages from the stages table that are linked to this agent
      const { data: linkedStages, error: linkedStagesError } = await supabase
        .from('stages')
        .select('id, name, agent_id')
        .eq('agent_id', agentData.id);

      console.log('Stages linked to agent in stages table:', linkedStages);

      if (!linkedStagesError && linkedStages && linkedStages.length > 0) {
        // Now find project_stages that match any of these stage definitions
        const { data: projectStages, error: projectStagesError } = await supabase
          .from('project_stages')
          .select('id, nome, status, agentes_ia')
          .eq('project_id', projectData.id)
          .order('inicio', { ascending: true });

        console.log('Project stages:', projectStages);

        if (!projectStagesError && projectStages && projectStages.length > 0) {
          // Find a project stage that matches any linked stage name and is not completed
          const matchedStage = projectStages.find(projectStage => {
            const stageMatch = linkedStages.some(linkedStage => 
              projectStage.nome.toLowerCase().includes(linkedStage.name.toLowerCase()) ||
              linkedStage.name.toLowerCase().includes(projectStage.nome.toLowerCase())
            );
            console.log('Checking project stage:', projectStage.nome, 'matches linked stage?', stageMatch, 'status:', projectStage.status);
            return stageMatch && projectStage.status !== 'completed';
          });

          console.log('Matched stage:', matchedStage);

          if (matchedStage) {
            console.log('Creating stage completion request for project stage:', matchedStage.id);
            
            // Check if request already exists for this stage and agent
            const { data: existingRequest } = await supabase
              .from('stage_completion_requests')
              .select('id')
              .eq('stage_id', matchedStage.id)
              .eq('agent_id', agentData.id)
              .eq('status', 'pending')
              .maybeSingle();

            if (existingRequest) {
              console.log('Request already exists, updating document_id');
              const { error: updateError } = await supabase
                .from('stage_completion_requests')
                .update({ document_id: document.id })
                .eq('id', existingRequest.id);

              if (updateError) {
                console.error('Error updating stage completion request:', updateError);
              } else {
                console.log('Stage completion request updated successfully');
              }
            } else {
              console.log('Creating new stage completion request');
              const { data: newRequest, error: requestError } = await supabase
                .from('stage_completion_requests')
                .insert({
                  project_id: projectData.id,
                  stage_id: matchedStage.id,
                  agent_id: agentData.id,
                  document_id: document.id,
                  requested_by: projectData.user_id,
                  status: 'pending'
                })
                .select();

              if (requestError) {
                console.error('Error creating stage completion request:', requestError);
                console.error('Request error details:', JSON.stringify(requestError));
              } else {
                console.log('Stage completion request created successfully:', newRequest);
              }
            }
          } else {
            console.log('No matching project stage found for linked stages');
          }
        }
      } else {
        console.log('No stages linked to this agent in stages table, or error:', linkedStagesError);
      }

      return new Response(
        JSON.stringify({ 
          success: true,
          response_content: responseContent,
          document_id: document.id
        }),
        {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          status: 200,
        }
      );
    }

    // Return only the response content
    return new Response(
      JSON.stringify({ 
        success: true,
        response_content: responseContent
      }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 200,
      }
    );

  } catch (error: any) {
    console.error('Error in chat function:', error);
    
    return new Response(JSON.stringify({
      success: false,
      error: error.message || 'Internal server error'
    }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});