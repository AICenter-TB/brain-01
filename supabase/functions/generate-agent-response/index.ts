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
    console.log('Generate agent response function called');
    
    const openAIApiKey = Deno.env.get('OPENAI_API_KEY');
    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    
    if (!openAIApiKey) {
      throw new Error('OPENAI_API_KEY not configured');
    }
    
    if (!supabaseUrl || !supabaseKey) {
      throw new Error('Supabase credentials not configured');
    }

    const supabase = createClient(supabaseUrl, supabaseKey);
    
    const { project_action_id, additional_documents } = await req.json();
    console.log('Processing project_action_id:', project_action_id);
    console.log('Additional documents:', additional_documents?.length || 0);
    
    if (!project_action_id) {
      throw new Error('project_action_id is required');
    }

    // Get project action details
    const { data: actionData, error: actionError } = await supabase
      .from('project_actions')
      .select('*')
      .eq('id', project_action_id)
      .single();

    if (actionError) {
      console.error('Error fetching project action:', actionError);
      throw new Error('Project action not found');
    }

    console.log('Action data retrieved:', actionData.title);

    // Get agent details
    const { data: agentData, error: agentError } = await supabase
      .from('agents')
      .select('*')
      .eq('id', actionData.agent_id)
      .single();

    if (agentError) {
      console.error('Error fetching agent:', agentError);
      throw new Error('Agent not found');
    }

    // Get complete project data from project_complete_view
    const { data: projectData, error: projectError } = await supabase
      .from('project_complete_view')
      .select('*')
      .eq('project_id', actionData.project_id)
      .single();

    if (projectError) {
      console.error('Error fetching project data:', projectError);
      throw new Error('Project data not found');
    }

    // Get vectorized documents for this project
    console.log('Fetching vectorized documents for project:', actionData.project_id);
    const { data: vectorizedDocs, error: docsError } = await supabase
      .from('documents')
      .select('content, metadata, document_type')
      .eq('project_id', actionData.project_id)
      .order('created_at', { ascending: false })
      .limit(5);

    if (docsError) {
      console.error('Error fetching vectorized documents:', docsError);
    }

    const vectorizedContext = vectorizedDocs && vectorizedDocs.length > 0
      ? `\n\nVECTORIZED PROJECT DATA:\n${vectorizedDocs.map((doc, idx) => 
          `\nDocument ${idx + 1} (${doc.document_type}):\n${doc.content}`
        ).join('\n')}`
      : '\n\nNo vectorized documents available for this project yet.';

    const additionalDocsContext = additional_documents && additional_documents.length > 0
      ? `\n\nADDITIONAL AGENT DOCUMENTS:\n${additional_documents.map((doc: any, idx: number) => 
          `\nDocument ${idx + 1} - ${doc.title} (by ${doc.agent_name}):\n${doc.content}`
        ).join('\n')}`
      : '';

    // Prepare context for the AI agent
    const projectContext = `
      Project: ${projectData.project_name}
      Client: ${projectData.client || 'Not specified'}
      Type: ${projectData.project_type || 'Not specified'}
      Description: ${projectData.description || 'Not specified'}
      Status: ${projectData.status}
      
      Scope Areas: ${projectData.scope_areas ? JSON.stringify(projectData.scope_areas) : 'Not specified'}
      Objectives: ${projectData.objectives ? JSON.stringify(projectData.objectives) : 'Not specified'}
      Priorities: ${projectData.priorities ? JSON.stringify(projectData.priorities) : 'Not specified'}
      Team Members: ${projectData.team_members ? JSON.stringify(projectData.team_members) : 'Not specified'}
      Stages: ${projectData.stages ? JSON.stringify(projectData.stages) : 'Not specified'}
      Preferences: ${projectData.preferences ? JSON.stringify(projectData.preferences) : 'Not specified'}
    `;

    const actionContext = `
      Action Title: ${actionData.title}
      Description: ${actionData.description}
      Priority: ${actionData.priority}
      Required Information: ${actionData.required_info?.join(', ') || 'None specified'}
      Research Type: ${actionData.external_research_type}
      Estimated Duration: ${actionData.estimated_duration}
    `;

    // Create the prompt for OpenAI
    const prompt = `${agentData.prompt}

PROJECT CONTEXT:
${projectContext}
${vectorizedContext}
${additionalDocsContext}

CURRENT ACTION:
${actionContext}

Based on the project context, vectorized project data, and your specialized role, provide a comprehensive analysis and actionable recommendations for this specific action. Structure your response with clear sections covering:

1. **Analysis Overview** - Your assessment of the current situation
2. **Key Findings** - Important insights relevant to this action
3. **Recommendations** - Specific, actionable steps to take
4. **Next Steps** - Immediate actions to implement
5. **Expected Outcomes** - What results to expect

Please provide detailed, professional insights that directly address the action requirements while considering the project's overall context and objectives.`;

    console.log('Generating AI response...');

    // Generate response using OpenAI
    const openAIResponse = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${openAIApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'gpt-4o-mini',
        messages: [
          { role: 'system', content: 'You are a professional business consultant and analyst. Provide comprehensive, actionable insights.' },
          { role: 'user', content: prompt }
        ],
        max_tokens: 2000,
        temperature: 0.7,
      }),
    });

    if (!openAIResponse.ok) {
      const errorText = await openAIResponse.text();
      console.error('OpenAI API error:', errorText);
      throw new Error(`OpenAI API error: ${openAIResponse.status} - ${errorText}`);
    }

    const aiData = await openAIResponse.json();
    console.log('AI response generated successfully');

    if (!aiData.choices || !aiData.choices[0] || !aiData.choices[0].message) {
      throw new Error('Invalid response from OpenAI API');
    }

    const responseContent = aiData.choices[0].message.content;

    // Save the response to agent_responses table
    const { data: responseData, error: saveError } = await supabase
      .from('agent_responses')
      .insert({
        project_action_id: project_action_id,
        agent_id: actionData.agent_id,
        project_id: actionData.project_id,
        response_content: responseContent,
        status: 'generated',
        metadata: {
          model: 'gpt-4o-mini',
          tokens_used: aiData.usage?.total_tokens || 0,
          generated_at: new Date().toISOString()
        }
      })
      .select();

    if (saveError) {
      console.error('Error saving response:', saveError);
      throw saveError;
    }

    // Save the document to agent_documents table
    const documentTitle = `${agentData.name} - ${actionData.title}`;
    const { data: documentData, error: documentError } = await supabase
      .from('agent_documents')
      .insert({
        agent_id: actionData.agent_id,
        project_id: actionData.project_id,
        title: documentTitle,
        content: responseContent,
        document_type: 'analysis',
      })
      .select();

    if (documentError) {
      console.error('Error saving document:', documentError);
      // Don't throw error here, response was saved successfully
    } else {
      console.log('Document saved successfully:', documentData[0]?.id);
    }

    // Update action status to completed
    const { error: updateError } = await supabase
      .from('project_actions')
      .update({ 
        status: 'completed',
        completed_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      })
      .eq('id', project_action_id);

    if (updateError) {
      console.error('Error updating action status:', updateError);
      // Don't throw error here, response was saved successfully
    }

    console.log('Response saved successfully:', responseData[0]?.id);

    return new Response(JSON.stringify({ 
      success: true, 
      response_id: responseData[0]?.id,
      response_content: responseContent,
      message: 'Agent response generated successfully!'
    }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });

  } catch (error) {
    console.error('Error in generate-agent-response function:', error);
    return new Response(JSON.stringify({ 
      error: error instanceof Error ? error.message : 'Unknown error',
      success: false 
    }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});