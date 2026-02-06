import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version, x-opaque-token, x-csrf-token",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { projectDescription } = await req.json();
    
    if (!projectDescription || projectDescription.trim().length < 10) {
      return new Response(
        JSON.stringify({ error: "Please provide a more detailed project description (at least 10 characters)." }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const OPENAI_API_KEY = Deno.env.get("OPENAI_API_KEY");
    if (!OPENAI_API_KEY) {
      throw new Error("OPENAI_API_KEY is not configured");
    }

    const today = new Date();
    const startDate = new Date(today);
    startDate.setDate(today.getDate() + 7); // Start in 1 week
    const endDate = new Date(startDate);
    endDate.setMonth(endDate.getMonth() + 3); // 3 months project

    const systemPrompt = `You are an expert project manager and consultant. Based on the user's project description, you will generate project structure with basic information and scope/objectives.

IMPORTANT: You must respond by calling the generate_project_data function with all the required data.
IMPORTANT: Only generate data for Basic Info (step 1) and Scope & Objectives (step 2). Do NOT generate team members, stages/schedule, or preferences.

Today's date: ${today.toISOString().split('T')[0]}
Suggested start date: ${startDate.toISOString().split('T')[0]}
Suggested end date: ${endDate.toISOString().split('T')[0]}

Guidelines:
- Create realistic, actionable content
- Focus areas should be specific and measurable
- Objectives should follow SMART criteria
- Priorities should be clear and impactful`;

    // AbortController para timeout de 5 minutos (300 segundos)
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 300000);

    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${OPENAI_API_KEY}`,
        "Content-Type": "application/json",
      },
      signal: controller.signal,
      body: JSON.stringify({
        model: "gpt-4o",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: `Generate project basic info and scope/objectives for: ${projectDescription}` }
        ],
        tools: [
          {
            type: "function",
            function: {
              name: "generate_project_data",
              description: "Generate project basic info and scope/objectives based on the description",
              parameters: {
                type: "object",
                properties: {
                  basicInfo: {
                    type: "object",
                    properties: {
                      nomeProjeto: { type: "string", description: "Project name (3-120 chars)" },
                      tipoProjeto: { type: "string", enum: ["Strategy & Foresight", "Open Innovation", "Digital Transformation", "Others"] },
                      cliente: { type: "string", description: "Client name" },
                      setor: { type: "string", enum: ["Industry", "Manufacture", "Services", "Finances", "Tech", "Health", "Logistic", "R&D", "Others"] },
                      descricao: { type: "string", description: "Project description (20-1000 chars)" }
                    },
                    required: ["nomeProjeto", "tipoProjeto", "cliente", "setor", "descricao"]
                  },
                  scopeObjectives: {
                    type: "object",
                    properties: {
                      areasFoco: { 
                        type: "array", 
                        items: { type: "string" },
                        description: "3-4 specific focus areas",
                        minItems: 3,
                        maxItems: 4
                      },
                      prioridades: { 
                        type: "array", 
                        items: { type: "string" },
                        description: "3-4 main priorities",
                        minItems: 3,
                        maxItems: 4
                      },
                      objetivosEspecificos: { 
                        type: "array", 
                        items: { type: "string" },
                        description: "3-4 SMART objectives",
                        minItems: 3,
                        maxItems: 4
                      },
                      dataInicio: { type: "string", description: "Start date in YYYY-MM-DD format" },
                      dataFimPrevista: { type: "string", description: "End date in YYYY-MM-DD format" }
                    },
                    required: ["areasFoco", "prioridades", "objetivosEspecificos", "dataInicio", "dataFimPrevista"]
                  }
                },
                required: ["basicInfo", "scopeObjectives"]
              }
            }
          }
        ],
        tool_choice: { type: "function", function: { name: "generate_project_data" } }
      }),
    });

    clearTimeout(timeoutId);

    if (!response.ok) {
      const errorText = await response.text();
      console.error("OpenAI API error:", response.status, errorText);
      
      if (response.status === 429) {
        return new Response(
          JSON.stringify({ error: "Too many requests. Please wait a moment and try again." }),
          { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      if (response.status === 401) {
        console.error("OpenAI API key is invalid");
        return new Response(
          JSON.stringify({ error: "AI service configuration error." }),
          { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      
      throw new Error(`OpenAI API error: ${response.status}`);
    }

    const data = await response.json();
    console.log("AI response:", JSON.stringify(data, null, 2));

    // Extract the function call result
    const toolCall = data.choices?.[0]?.message?.tool_calls?.[0];
    if (!toolCall || toolCall.function.name !== "generate_project_data") {
      throw new Error("Invalid AI response format");
    }

    const projectData = JSON.parse(toolCall.function.arguments);

    return new Response(
      JSON.stringify({ success: true, data: projectData }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );

  } catch (error) {
    console.error("Error generating project data:", error);
    
    // Tratamento específico para timeout
    if (error instanceof Error && error.name === 'AbortError') {
      return new Response(
        JSON.stringify({ error: "Request timed out. Please try again with a simpler description." }),
        { status: 408, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }
    
    return new Response(
      JSON.stringify({ error: error instanceof Error ? error.message : "Failed to generate project data" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
