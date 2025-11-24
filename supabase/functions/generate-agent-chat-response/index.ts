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
    const perplexityApiKey = Deno.env.get('PERPLEXITY_API_KEY');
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

    console.log('Generating agent response for project');

    // Fetch agent data
    const { data: agentData, error: agentError } = await supabase
      .from('agents')
      .select('*')
      .eq('id', agent_id)
      .single();

    if (agentError) {
      console.error('Error fetching agent');
      throw new Error('Agent not found');
    }

    // Fetch project data
    const { data: projectData, error: projectError } = await supabase
      .from('projects')
      .select('*')
      .eq('id', project_id)
      .single();

    if (projectError) {
      console.error('Error fetching project');
      throw new Error('Project not found');
    }

    // Check if agent is external - use Perplexity flow
    if (agentData.agent_type === 'external') {
      console.log('External agent detected - using Perplexity flow');
      
      if (!perplexityApiKey) {
        throw new Error('PERPLEXITY_API_KEY not configured for external agent');
      }

      // Step 1: Use ChatGPT to format the search query based on agent prompt and user message
      console.log('Step 1: Formatting search query with ChatGPT...');
      
      const queryFormattingPrompt = `You are ${agentData.name}, ${agentData.description}.

${agentData.prompt || ''}

Based on your role and expertise, format the following user request into an optimized search query for market research. Return ONLY the search query, nothing else.

User request: ${user_message}`;

      const queryFormattingResponse = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${openAIApiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: 'gpt-4o-mini',
          messages: [
            { role: 'system', content: 'You are a search query optimizer. Format user requests into effective search queries.' },
            { role: 'user', content: queryFormattingPrompt }
          ],
          max_tokens: 200,
          temperature: 0.3,
        }),
      });

      if (!queryFormattingResponse.ok) {
        console.error('Error formatting query with ChatGPT');
        throw new Error('Failed to format search query');
      }

      const queryFormattingData = await queryFormattingResponse.json();
      const searchQuery = queryFormattingData.choices[0].message.content.trim();
      
      console.log('Formatted search query:', searchQuery);

      // Step 2: Search with Perplexity
      console.log('Step 2: Searching with Perplexity...');
      
      const perplexityResponse = await fetch('https://api.perplexity.ai/chat/completions', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${perplexityApiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: 'sonar',
          messages: [
            {
              role: 'system',
              content: 'You are a market research assistant. Provide comprehensive, detailed and accurate information based on current online data. Be thorough and include all relevant details, data points, and sources.'
            },
            {
              role: 'user',
              content: searchQuery
            }
          ],
          temperature: 0.2,
          max_tokens: 4000,
        }),
      });

      if (!perplexityResponse.ok) {
        const errorText = await perplexityResponse.text();
        console.error('Perplexity API error:', {
          status: perplexityResponse.status,
          statusText: perplexityResponse.statusText,
          body: errorText
        });
        throw new Error(`Perplexity API failed: ${perplexityResponse.status} - ${errorText}`);
      }

      const perplexityData = await perplexityResponse.json();
      const searchResults = perplexityData.choices[0].message.content;
      
      console.log('Perplexity search completed');

      // Step 3: Use ChatGPT to process results and generate final response
      console.log('Step 3: Processing results with ChatGPT...');
      
      const processingPrompt = `You are ${agentData.name}, ${agentData.description}.

${agentData.prompt || ''}

PROJECT CONTEXT:
- Project: ${projectData.nome}
- Description: ${projectData.descricao || 'No description available'}
- Client: ${projectData.cliente || 'Not specified'}

MARKET RESEARCH RESULTS (from Perplexity):
${searchResults}

USER REQUEST:
${user_message}

INSTRUCTIONS:
Organize e formate os resultados da pesquisa de mercado acima de forma clara e profissional em Markdown.

REGRAS CRÍTICAS:
- NÃO use JSON ou estruturas de código - apenas Markdown formatado
- NÃO crie links clicáveis [texto](url) - mencione URLs apenas como referências de texto quando absolutamente necessário
- Use APENAS formatação Markdown: títulos (# ## ###), listas (- •), tabelas (|), negrito (**texto**), itálico (*texto*)
- Apresente TODOS os dados da pesquisa de forma estruturada e visualmente organizada
- Use tabelas para dados comparativos
- Use seções com títulos claros
- Use listas para enumerar pontos
- Mantenha o conteúdo completo - não corte no meio
- Escreva em Português (pt-BR)
- Foque em apresentar a informação de forma clara e fácil de ler na tela`;

      const finalResponse = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${openAIApiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: 'gpt-4o-mini',
          messages: [
            { role: 'system', content: 'You are a professional formatter and organizer. Your job is to take research data and present it clearly with proper Markdown formatting. Preserve all information and complete all content.' },
            { role: 'user', content: processingPrompt }
          ],
          max_tokens: 4000,
          temperature: 0.3,
        }),
      });

      if (!finalResponse.ok) {
        console.error('Error processing results with ChatGPT');
        throw new Error('Failed to generate final response');
      }

      const finalData = await finalResponse.json();
      const responseContent = finalData.choices[0].message.content;

      console.log('External agent response generated successfully');

      // Step 4: Create embeddings with OpenAI for vectorization
      console.log('Step 4: Creating embeddings...');
      
      const embeddingResponse = await fetch('https://api.openai.com/v1/embeddings', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${openAIApiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: 'text-embedding-3-small',
          input: responseContent,
        }),
      });

      if (embeddingResponse.ok) {
        const embeddingData = await embeddingResponse.json();
        const embedding = embeddingData.data[0].embedding;
        
        // Save to documents table with embedding
        await supabase
          .from('documents')
          .insert({
            project_id: project_id,
            content: responseContent,
            document_type: 'external_research',
            embedding: JSON.stringify(embedding),
            metadata: {
              agent_id: agent_id,
              agent_name: agentData.name,
              search_query: searchQuery,
              timestamp: new Date().toISOString()
            }
          });
        
        console.log('Embeddings created and saved');
      }

      // If save_as_document is true, save as agent document too
      if (save_as_document) {
        console.log('Saving as document...');
        
        const { data: document, error: docError } = await supabase
          .from('agent_documents')
          .insert({
            project_id: projectData.id,
            agent_id: agentData.id,
            title: `${agentData.name} - Market Research ${new Date().toLocaleDateString()}`,
            content: responseContent,
            document_type: 'research',
            status: 'generated',
            metadata: {
              generated_from: 'external_research',
              search_query: searchQuery
            }
          })
          .select()
          .single();

        if (!docError && document) {
          console.log('Document saved successfully');
          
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
      }

      // Return the response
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
    }


    // INTERNAL AGENT FLOW - Continue with normal processing
    console.log('Internal agent detected - using standard flow');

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
    
    // Check if all flags are disabled (minimal scenario)
    const allFlagsDisabled = !use_agent_prompt && !hasDocuments && !hasProjectVectorization && !use_chat_context;
    
    // If all flags are disabled, add information about the APIs used
    if (allFlagsDisabled) {
      systemPrompt += `

When asked about your capabilities, technical details, or "who you are", you should mention that you are powered by OpenAI's language models for general conversations and reasoning, and you have access to Perplexity AI for conducting real-time web searches and market research when needed.`;
    }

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
      console.error('OpenAI API error occurred');
      throw new Error('Failed to generate response');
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
        console.error('Error saving document');
        throw new Error('Failed to save document');
      }

      console.log('Document saved successfully');

      // Find stages linked to this agent through the stages table
      console.log('Looking for stages linked to agent');
      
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
            console.log('Checking project stage match');
            return stageMatch && projectStage.status !== 'completed';
          });

          console.log('Matched stage:', matchedStage);

          if (matchedStage) {
            console.log('Creating stage completion request');
            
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
                console.error('Error updating stage completion request');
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
                console.error('Error creating stage completion request');
              } else {
                console.log('Stage completion request created successfully');
              }
            }
          } else {
            console.log('No matching project stage found for linked stages');
          }
        }
      } else {
        console.log('No stages linked to this agent in stages table');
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
    console.error('Error in chat function');
    
    return new Response(JSON.stringify({
      success: false,
      error: 'An error occurred while processing your request'
    }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});