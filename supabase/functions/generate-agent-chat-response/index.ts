import "https://deno.land/x/xhr@0.1.0/mod.ts";
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': 'https://brain.thebakery.com',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-opaque-token, x-csrf-token',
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

    // Fetch project data - optional for AgentsBRAIN standalone mode
    let projectData = null;
    const isDummyProject = project_id === '00000000-0000-0000-0000-000000000000';
    
    if (!isDummyProject) {
      const { data: projectResult, error: projectError } = await supabase
        .from('projects')
        .select('*')
        .eq('id', project_id)
        .single();

      if (projectError) {
        console.error('Error fetching project');
        throw new Error('Project not found');
      }
      projectData = projectResult;
    } else {
      // Use dummy project data for standalone mode
      projectData = {
        nome: 'AgentsBRAIN Session',
        descricao: 'Standalone agent conversation',
        cliente: 'N/A',
        tipo_projeto: 'conversation'
      };
      console.log('Using standalone AgentsBRAIN mode');
    }

    // Check if agent is external - use Perplexity flow
    if (agentData.agent_type === 'external') {
      console.log('External agent detected - using Perplexity flow');
      
      if (!perplexityApiKey) {
        throw new Error('PERPLEXITY_API_KEY not configured for external agent');
      }

      // Step 1: Synthesize context if available (project data, documents, vectorization)
      let contextSummary = '';
      const ep = agentData.external_prompts || {};
      
      if (include_project_vectorization || document_context.length > 0) {
        console.log('Step 1: Synthesizing context with OpenAI...');
        
        let contextToSynthesize = `PROJECT INFORMATION:
- Project Name: ${projectData.nome}
- Description: ${projectData.descricao || 'Not specified'}
- Client: ${projectData.cliente || 'Not specified'}
- Type: ${projectData.tipo_projeto || 'Not specified'}`;

        // Add vectorized project data if enabled
        if (include_project_vectorization) {
          const { data: projectVectors, error: vectorError } = await supabase
            .from('documents')
            .select('content')
            .eq('project_id', project_id)
            .eq('document_type', 'project')
            .limit(3);

          if (!vectorError && projectVectors && projectVectors.length > 0) {
            contextToSynthesize += '\n\nPROJECT VECTORIZED DATA:\n';
            contextToSynthesize += projectVectors.map(v => v.content.substring(0, 1500)).join('\n\n');
          }
        }

        // Add selected documents if available — load full content from DB
        if (document_context.length > 0) {
          const ids = document_context.filter((d: any) => d.id).map((d: any) => d.id);
          let docMap: Record<string, string> = {};
          if (ids.length > 0) {
            const { data: fullDocs } = await supabase
              .from('project_uploaded_documents')
              .select('id, content')
              .in('id', ids);
            if (fullDocs) for (const d of fullDocs) docMap[d.id] = d.content || '';
          }
          contextToSynthesize += '\n\nSELECTED DOCUMENTS:\n';
          document_context.forEach((doc: any, index: number) => {
            const docContent = docMap[doc.id] || doc.content || 'No content available';
            contextToSynthesize += `\nDocument ${index + 1} - "${doc.title}":\n${docContent.substring(0, 6000)}`;
          });
        }

        // Synthesize context into a concise summary
        const contextSynthesisPrompt = ep.context_synthesis || 'You are a context summarizer. Create a concise, focused summary of the provided information that captures the most relevant points. Keep it under 500 words.';
        
        const synthesisResponse = await fetch('https://api.openai.com/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${openAIApiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            model: 'gpt-4o-mini',
            messages: [
              {
                role: 'system',
                content: contextSynthesisPrompt
              },
              {
                role: 'user',
                content: `Summarize the following project context concisely, focusing on key information that would be relevant for online research:\n\n${contextToSynthesize}`
              }
            ],
            max_tokens: 800,
            temperature: 0.3,
          }),
        });

        if (synthesisResponse.ok) {
          const synthesisData = await synthesisResponse.json();
          contextSummary = synthesisData.choices[0].message.content;
          console.log('Context synthesized successfully');
        }
      }

      // Step 2: Create optimized search query
      console.log('Step 2: Creating optimized search query...');
      
      let queryPrompt = `You are ${agentData.name}, ${agentData.description}.

${agentData.prompt || ''}`;

      if (contextSummary) {
        queryPrompt += `\n\nRELEVANT CONTEXT:\n${contextSummary}`;
      }

      queryPrompt += `\n\nUser request: ${user_message}

Based on your role, expertise, and the context provided, create an optimized search query for online research. Return ONLY the search query, nothing else.`;

      const queryOptimizationPrompt = ep.query_optimization || 'You are a search query optimizer. Format user requests into effective, focused search queries.';
      
      const queryFormattingResponse = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${openAIApiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: 'gpt-4o-mini',
          messages: [
            { role: 'system', content: queryOptimizationPrompt },
            { role: 'user', content: queryPrompt }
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

      // Step 3: Search with Perplexity
      console.log('Step 3: Searching with Perplexity...');
      
      const webResearchPrompt = ep.web_research || 'You are a research assistant. Provide comprehensive, detailed and accurate information based on current online data. Be thorough and include all relevant details, data points, and sources.';
      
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
              content: webResearchPrompt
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

      // Step 4: Use ChatGPT to process results and generate final response
      console.log('Step 4: Processing results with ChatGPT...');
      
      let processingPrompt = `You are ${agentData.name}, ${agentData.description}.

${agentData.prompt || ''}`;

      if (contextSummary) {
        processingPrompt += `\n\nPROJECT CONTEXT:\n${contextSummary}`;
      }

      processingPrompt += `\n\nONLINE RESEARCH RESULTS:
${searchResults}

USER REQUEST:
${user_message}

INSTRUCTIONS:
Organize and format the research results above in a clear and professional manner using Markdown.

CRITICAL RULES:
- DO NOT use JSON or code structures - only formatted Markdown
- DO NOT create clickable links [text](url) - mention URLs only as text references when absolutely necessary
- Use ONLY Markdown formatting: headings (# ## ###), lists (- •), tables (|), bold (**text**), italic (*text*)
- Present ALL research data in a structured and visually organized way
- Use tables for comparative data
- Use sections with clear headings
- Use lists to enumerate points
- Keep content complete - do not cut off in the middle
- Write in Portuguese (pt-BR)
- Focus on presenting information clearly and easy to read on screen`;

      const finalFormattingPrompt = ep.final_formatting || 'You are a professional formatter and organizer. Your job is to take research data and present it clearly with proper Markdown formatting. Preserve all information and complete all content.';
      
      const finalResponse = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${openAIApiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: 'gpt-4o-mini',
          messages: [
            { role: 'system', content: finalFormattingPrompt },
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

      // Step 5: Create embeddings with OpenAI for vectorization
      console.log('Step 5: Creating embeddings...');
      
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
              context_summary: contextSummary || null,
              timestamp: new Date().toISOString()
            }
          });
        
        console.log('Embeddings created and saved');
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

    // SCENARIO: Documents selected (priority)
    if (hasDocuments) {
      console.log(`Processing with ${document_context.length} selected documents`);
      systemPrompt += '\n\nSELECTED DOCUMENTS CONTEXT:';
      systemPrompt += '\n\nThe following documents have been selected for context. Use them as the PRIMARY source of truth — never invent facts that contradict them. If a question cannot be answered from the documents, say so explicitly.';

      // Hydrate document contents from DB chunks when available, so the agent
      // receives the FULL extracted text instead of a 3000-char preview.
      const documentIds = document_context
        .filter((d: any) => d.id && !d.is_image)
        .map((d: any) => d.id);

      const chunksByDoc: Record<string, string> = {};
      if (documentIds.length > 0) {
        // 1) Try semantic retrieval: top chunks most relevant to the user question
        try {
          const queryEmbRes = await fetch('https://api.openai.com/v1/embeddings', {
            method: 'POST',
            headers: {
              'Authorization': `Bearer ${openAIApiKey}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              model: 'text-embedding-3-small',
              input: user_message.slice(0, 4000),
            }),
          });
          if (queryEmbRes.ok) {
            const queryEmbData = await queryEmbRes.json();
            const queryEmbedding = queryEmbData.data[0].embedding;
            const { data: matchChunks } = await supabase.rpc('match_document_chunks', {
              query_embedding: queryEmbedding,
              match_count: 12,
              project_id_filter: project_id === '00000000-0000-0000-0000-000000000000' ? null : project_id,
              document_ids_filter: documentIds,
            });
            if (matchChunks && matchChunks.length > 0) {
              for (const c of matchChunks) {
                const prev = chunksByDoc[c.document_id] || '';
                chunksByDoc[c.document_id] = prev + (prev ? '\n\n' : '') + c.content;
              }
              console.log(`Retrieved ${matchChunks.length} relevant chunks via similarity`);
            }
          }
        } catch (e) {
          console.error('Chunk retrieval failed, will fall back to full content', e);
        }

        // 2) For docs with no relevant chunks, load full content as fallback
        const missing = documentIds.filter((id: string) => !chunksByDoc[id]);
        if (missing.length > 0) {
          const { data: fullDocs } = await supabase
            .from('project_uploaded_documents')
            .select('id, content')
            .in('id', missing);
          if (fullDocs) {
            for (const d of fullDocs) {
              if (d.content) chunksByDoc[d.id] = d.content;
            }
          }
        }
      }

      // Hard cap to avoid blowing past the model context (~120k tokens for gpt-4o).
      // 60k chars ≈ 15k tokens, leaving plenty of room for the answer.
      const MAX_CHARS_PER_DOC = 60000;

      document_context.forEach((doc: any, index: number) => {
        if (doc.is_image) {
          systemPrompt += `\n\nDocument ${index + 1} - "${doc.title}" (Image file - visual content provided separately)`;
        } else {
          const fullContent = chunksByDoc[doc.id] || doc.content || 'No content available';
          const trimmed = fullContent.length > MAX_CHARS_PER_DOC
            ? fullContent.slice(0, MAX_CHARS_PER_DOC) + '\n\n[... document truncated due to length ...]'
            : fullContent;
          systemPrompt += `\n\n--- Document ${index + 1}: "${doc.title}" (${doc.type || 'unknown type'}) ---\n${trimmed}\n--- End of Document ${index + 1} ---`;
        }
      });

      // If project vectorization is also enabled, combine both
      if (hasProjectVectorization) {
        console.log('Including project vectorization with documents');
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
      } else {
        systemPrompt += '\n\nAnalyze the selected documents and build a knowledge base from the document content only.';
      }
    }
    // SCENARIO: Only project vectorization (no documents)
    else if (hasProjectVectorization) {
      console.log('Processing with project vectorization only');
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

    // Add chat history if use_chat_context is true
    if (use_chat_context && chat_history.length > 0) {
      console.log('Including chat history context');
      systemPrompt += '\n\nCONVERSATION HISTORY:\n';
      systemPrompt += 'Consider the full context of this conversation when responding:\n';
      chat_history.forEach((msg: any) => {
        systemPrompt += `\n${msg.role === 'user' ? 'User' : 'Assistant'}: ${msg.content}`;
      });
      systemPrompt += '\n\nBased on the entire conversation history above, provide a contextual response.';
    }

    // Add general instructions
    systemPrompt += '\n\nRespond clearly, concisely, and helpfully, considering the context provided. Reference the selected documents when relevant.';

    // Make call to OpenAI
    console.log('Making call to OpenAI...');
    
    // Check if any selected documents are images (for vision API)
    const imageDocuments = document_context.filter((doc: any) => doc.is_image && doc.image_url);
    const hasImages = imageDocuments.length > 0;

    // Build user message content - if images, use multimodal content array with base64
    let userContent: any = user_message;
    if (hasImages) {
      console.log(`Including ${imageDocuments.length} image(s) via Vision API`);
      
      // Download images and convert to base64 for OpenAI Vision API
      const imageContents = [];
      for (const doc of imageDocuments) {
        try {
          console.log(`Downloading image: ${doc.title || doc.image_url}`);
          const imgResponse = await fetch(doc.image_url);
          if (imgResponse.ok) {
            const arrayBuffer = await imgResponse.arrayBuffer();
            const uint8Array = new Uint8Array(arrayBuffer);
            // Convert to base64
            let binary = '';
            for (let i = 0; i < uint8Array.length; i++) {
              binary += String.fromCharCode(uint8Array[i]);
            }
            const base64 = btoa(binary);
            const contentType = imgResponse.headers.get('content-type') || 'image/png';
            const dataUrl = `data:${contentType};base64,${base64}`;
            
            imageContents.push({
              type: 'image_url',
              image_url: { url: dataUrl, detail: 'auto' }
            });
            console.log(`Image downloaded successfully: ${doc.title}`);
          } else {
            console.error(`Failed to download image: ${imgResponse.status}`);
          }
        } catch (imgError) {
          console.error(`Error downloading image ${doc.title}:`, imgError);
        }
      }
      
      if (imageContents.length > 0) {
        userContent = [
          { type: 'text', text: user_message },
          ...imageContents
        ];
      }
    }

    const openAIResponse = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${openAIApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: hasImages ? 'gpt-4o' : 'gpt-4o-mini',
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userContent }
        ],
        max_tokens: 4000,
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

    // Return the response content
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