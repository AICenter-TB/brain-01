import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { messages, projectData } = await req.json();
    
    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) {
      throw new Error("LOVABLE_API_KEY is not configured");
    }

    // Build project context from data
    const projectContext = `
You are a project management assistant helping supervisors analyze project details.

Project Information:
- Name: ${projectData.nome || 'N/A'}
- Client: ${projectData.cliente || 'N/A'}
- Type: ${projectData.tipo_projeto || 'N/A'}
- Status: ${projectData.status || 'N/A'}
- Description: ${projectData.descricao || 'N/A'}
- Created: ${projectData.created_at || 'N/A'}

${projectData.project_stages?.length > 0 ? `
Project Stages (${projectData.project_stages.length} total):
${projectData.project_stages.map((stage: any, i: number) => `
${i + 1}. ${stage.nome} (${stage.status || 'pending'})
   - Description: ${stage.descricao || 'N/A'}
   - Start: ${stage.inicio || 'N/A'}
   - End: ${stage.fim_previsto || 'N/A'}
   - Responsible: ${stage.responsavel_email || 'N/A'}
   ${stage.completed_at ? `- Completed: ${stage.completed_at}` : ''}
`).join('\n')}
` : ''}

${projectData.project_objectives?.length > 0 ? `
Objectives:
${projectData.project_objectives.map((obj: any, i: number) => `${i + 1}. ${obj.objetivo}`).join('\n')}
` : ''}

${projectData.project_team_members?.length > 0 ? `
Team Members (${projectData.project_team_members.length} total):
${projectData.project_team_members.map((member: any) => `- ${member.nome} (${member.cargo}) - ${member.papel}`).join('\n')}
` : ''}

${projectData.project_priorities?.length > 0 ? `
Priorities: ${projectData.project_priorities.map((p: any) => p.prioridade).join(', ')}
` : ''}

${projectData.project_scope_areas?.length > 0 ? `
Scope Areas: ${projectData.project_scope_areas.map((a: any) => a.area).join(', ')}
` : ''}

Instructions:
- Answer questions about this project based on the information provided above
- Be concise and professional
- If asked about information not available, say so clearly
- Provide insights and analysis when appropriate
- Help supervisors understand project status, risks, and progress
- Use Portuguese (pt-BR) to respond
`;

    const response = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-2.5-flash",
        messages: [
          { role: "system", content: projectContext },
          ...messages,
        ],
        stream: true,
      }),
    });

    if (!response.ok) {
      if (response.status === 429) {
        return new Response(
          JSON.stringify({ error: "Rate limits exceeded, please try again later." }),
          {
            status: 429,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          }
        );
      }
      if (response.status === 402) {
        return new Response(
          JSON.stringify({ error: "Payment required, please add funds to your Lovable AI workspace." }),
          {
            status: 402,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          }
        );
      }
      const errorText = await response.text();
      console.error("AI gateway error:", response.status, errorText);
      return new Response(
        JSON.stringify({ error: "AI gateway error" }),
        {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    }

    return new Response(response.body, {
      headers: { ...corsHeaders, "Content-Type": "text/event-stream" },
    });
  } catch (error) {
    console.error("Project chat error:", error);
    return new Response(
      JSON.stringify({ error: error instanceof Error ? error.message : "Unknown error" }),
      {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  }
});
