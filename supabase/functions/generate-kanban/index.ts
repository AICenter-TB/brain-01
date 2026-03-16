import "https://deno.land/x/xhr@0.1.0/mod.ts";
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const openAIApiKey = Deno.env.get('OPENAI_API_KEY');

const corsHeaders = {
  'Access-Control-Allow-Origin': 'https://brain.thebakery.com',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { projectId, customPrompt } = await req.json();

    if (!projectId) {
      throw new Error('Project ID is required');
    }

    // Create Supabase client
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

    const headers = new Headers();
    headers.set('apikey', supabaseKey);
    headers.set('Authorization', `Bearer ${supabaseKey}`);
    headers.set('Content-Type', 'application/json');

    // Fetch project data
    const projectResponse = await fetch(
      `${supabaseUrl}/rest/v1/project_complete_view?project_id=eq.${projectId}`,
      { headers }
    );

    if (!projectResponse.ok) {
      throw new Error('Failed to fetch project data');
    }

    const projects = await projectResponse.json();
    const project = projects[0];

    if (!project) {
      throw new Error('Project not found');
    }

    // Build project context
    const projectContext = `
Project: ${project.project_name}
Client: ${project.client}
Description: ${project.description}

Scope Areas: ${project.scope_areas || 'None'}
Objectives: ${project.objectives || 'None'}
Priorities: ${project.priorities || 'None'}
Team: ${project.team_members || 'None'}
Stages: ${project.stages || 'None'}
    `.trim();

    const systemPrompt = `You are an AI assistant that generates Kanban board structures in JSON format.
Create a comprehensive Kanban board with columns and tasks based on the project information provided.

IMPORTANT: You must return ONLY valid JSON in this exact format:
{
  "columns": [
    {
      "title": "Column Name",
      "color": "#hexcolor",
      "tasks": [
        {
          "title": "Task Title",
          "description": "Task description",
          "priority": "low|medium|high",
          "color": "#hexcolor"
        }
      ]
    }
  ]
}

Guidelines:
- Create 4-6 columns representing workflow stages
- Each column should have 2-5 relevant tasks
- Use varied colors for visual distinction (#6366f1, #8b5cf6, #06b6d4, #10b981, #f59e0b, #ef4444, #ec4899, #14b8a6)
- Make tasks specific and actionable based on project context
- Set appropriate priorities (low, medium, high)
- Ensure tasks align with project stages and objectives`;

    const userPrompt = customPrompt 
      ? `${projectContext}\n\nCustom instructions: ${customPrompt}`
      : projectContext;

    console.log('Calling OpenAI API...');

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
        temperature: 0.7,
      }),
    });

    if (!openAIResponse.ok) {
      const errorText = await openAIResponse.text();
      console.error('OpenAI API error:', errorText);
      throw new Error('OpenAI API request failed');
    }

    const aiResponse = await openAIResponse.json();
    const content = aiResponse.choices[0].message.content;

    console.log('AI Response:', content);

    // Parse the AI response
    let kanbanData;
    try {
      // Try to extract JSON from markdown code blocks if present
      const jsonMatch = content.match(/```(?:json)?\s*(\{[\s\S]*\})\s*```/);
      const jsonString = jsonMatch ? jsonMatch[1] : content;
      kanbanData = JSON.parse(jsonString);
    } catch (parseError) {
      console.error('Error parsing AI response:', parseError);
      throw new Error('Failed to parse AI response as JSON');
    }

    return new Response(JSON.stringify(kanbanData), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });

  } catch (error) {
    console.error('Error in generate-kanban:', error);
    return new Response(JSON.stringify({ 
      error: error instanceof Error ? error.message : 'Unknown error' 
    }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
