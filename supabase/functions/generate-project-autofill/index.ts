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
    const { projectDescription } = await req.json();
    
    if (!projectDescription || projectDescription.trim().length < 10) {
      return new Response(
        JSON.stringify({ error: "Please provide a more detailed project description (at least 10 characters)." }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) {
      throw new Error("LOVABLE_API_KEY is not configured");
    }

    const today = new Date();
    const startDate = new Date(today);
    startDate.setDate(today.getDate() + 7); // Start in 1 week
    const endDate = new Date(startDate);
    endDate.setMonth(endDate.getMonth() + 3); // 3 months project

    const systemPrompt = `You are an expert project manager and consultant. Based on the user's project description, you will generate a complete project structure with all necessary information.

IMPORTANT: You must respond by calling the generate_project_data function with all the required data.

Today's date: ${today.toISOString().split('T')[0]}
Suggested start date: ${startDate.toISOString().split('T')[0]}
Suggested end date: ${endDate.toISOString().split('T')[0]}

Guidelines:
- Create realistic, actionable content
- Focus areas should be specific and measurable
- Objectives should follow SMART criteria
- Priorities should be clear and impactful
- Stages should have logical progression
- Communication style should match the project type`;

    const response = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-3-flash-preview",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: `Generate a complete project structure for: ${projectDescription}` }
        ],
        tools: [
          {
            type: "function",
            function: {
              name: "generate_project_data",
              description: "Generate complete project data based on the description",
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
                  },
                  teamMembers: {
                    type: "array",
                    items: {
                      type: "object",
                      properties: {
                        nome: { type: "string", description: "Team member name" },
                        email: { type: "string", description: "Team member email (use @example.com domain)" },
                        papel: { type: "string", description: "Role in the project" },
                        permissoes: { 
                          type: "array", 
                          items: { type: "string", enum: ["View", "Edit", "Comment", "Approve", "Manage Team", "Configure Project"] }
                        }
                      },
                      required: ["nome", "email", "papel", "permissoes"]
                    },
                    description: "3-4 suggested team members with realistic roles",
                    minItems: 3,
                    maxItems: 4
                  },
                  etapas: {
                    type: "array",
                    items: {
                      type: "object",
                      properties: {
                        nome: { type: "string", description: "Stage name" },
                        descricao: { type: "string", description: "Stage description" },
                        inicio: { type: "string", description: "Stage start date YYYY-MM-DD" },
                        fimPrevisto: { type: "string", description: "Stage end date YYYY-MM-DD" }
                      },
                      required: ["nome", "descricao", "inicio", "fimPrevisto"]
                    },
                    description: "3-5 project stages with sequential dates",
                    minItems: 3,
                    maxItems: 5
                  },
                  preferences: {
                    type: "object",
                    properties: {
                      comunicacao: { type: "string", enum: ["formal", "informal", "mista"] }
                    },
                    required: ["comunicacao"]
                  }
                },
                required: ["basicInfo", "scopeObjectives", "teamMembers", "etapas", "preferences"]
              }
            }
          }
        ],
        tool_choice: { type: "function", function: { name: "generate_project_data" } }
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error("AI gateway error:", response.status, errorText);
      
      if (response.status === 429) {
        return new Response(
          JSON.stringify({ error: "Too many requests. Please wait a moment and try again." }),
          { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      if (response.status === 402) {
        return new Response(
          JSON.stringify({ error: "AI service unavailable. Please contact support." }),
          { status: 402, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      
      throw new Error(`AI gateway error: ${response.status}`);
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
    return new Response(
      JSON.stringify({ error: error instanceof Error ? error.message : "Failed to generate project data" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
