import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.3";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version, x-opaque-token, x-csrf-token",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { projectDescription } = await req.json();

    if (!projectDescription || projectDescription.trim().length < 10) {
      return new Response(
        JSON.stringify({
          error:
            "Please provide a more detailed project description (at least 10 characters).",
        }),
        {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    }

    const OPENAI_API_KEY = Deno.env.get("OPENAI_API_KEY");
    if (!OPENAI_API_KEY) {
      throw new Error("OPENAI_API_KEY is not configured");
    }

    // Load agent catalog (only available agents)
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabaseAdmin = createClient(supabaseUrl, supabaseKey);

    const { data: agents } = await supabaseAdmin
      .from("agents")
      .select("id, name, description, category, color, icon, icone_url, is_plus, agent_type")
      .eq("status", "available");

    // Build a compact catalog text (grouped by category) for the AI prompt
    const grouped: Record<string, any[]> = {};
    (agents || []).forEach((a: any) => {
      const cat = a.category || "Other";
      if (!grouped[cat]) grouped[cat] = [];
      grouped[cat].push(a);
    });

    const catalogText = Object.entries(grouped)
      .map(([cat, list]) => {
        const lines = list
          .map(
            (a: any) =>
              `    - id: ${a.id} | name: "${a.name}"${
                a.description ? ` | desc: ${a.description.slice(0, 100)}` : ""
              }`
          )
          .join("\n");
        return `  Category: ${cat}\n${lines}`;
      })
      .join("\n\n");

    const today = new Date();
    const startDate = new Date(today);
    startDate.setDate(today.getDate() + 7);
    const endDate = new Date(startDate);
    endDate.setMonth(endDate.getMonth() + 3);

    const systemPrompt = `You are an expert project manager. Based on the user's project description, generate the project's basic info, scope and an organized list of EXECUTION BLOCKS.

Each execution block represents a logical phase / workstream of the project (e.g. "Discovery", "Strategy Definition", "Pilot Launch", "Scaling"). Inside each block, list the specific tasks that need to be executed.

For each task, you may EITHER:
  (a) Reference an existing agent from the catalog below (set templateAgentId to a real id).
  (b) Define a custom task (leave templateAgentId as an empty string ""). Use this when no catalog agent fits.

AVAILABLE AGENT CATALOG:

${catalogText || "(empty)"}

RULES:
1. Generate 2 to 5 execution blocks, in logical execution order.
2. Each block must have between 2 and 6 tasks.
3. Prefer real agents from the catalog (use exact ids). Only create custom tasks when nothing in the catalog fits.
4. NEVER invent agent ids. If unsure, use a custom task with empty templateAgentId.
5. Block names must be short and clear (max 5 words).
6. Task names should be specific and action-oriented.

Today's date: ${today.toISOString().split("T")[0]}
Suggested start date: ${startDate.toISOString().split("T")[0]}
Suggested end date: ${endDate.toISOString().split("T")[0]}`;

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
          {
            role: "user",
            content: `Generate the full project setup (basic info, scope, and execution blocks with tasks) for: ${projectDescription}`,
          },
        ],
        tools: [
          {
            type: "function",
            function: {
              name: "generate_project_data",
              description: "Generate project data with execution blocks and tasks",
              parameters: {
                type: "object",
                properties: {
                  basicInfo: {
                    type: "object",
                    properties: {
                      nomeProjeto: {
                        type: "string",
                        description: "Project name (3-120 chars)",
                      },
                      tipoProjeto: {
                        type: "string",
                        enum: [
                          "Strategy & Foresight",
                          "Open Innovation",
                          "Digital Transformation",
                          "Others",
                        ],
                      },
                      cliente: { type: "string", description: "Client name" },
                      setor: {
                        type: "string",
                        enum: [
                          "Industry",
                          "Manufacture",
                          "Services",
                          "Finances",
                          "Tech",
                          "Health",
                          "Logistic",
                          "R&D",
                          "Others",
                        ],
                      },
                      descricao: {
                        type: "string",
                        description: "Project description (20-1000 chars)",
                      },
                    },
                    required: [
                      "nomeProjeto",
                      "tipoProjeto",
                      "cliente",
                      "setor",
                      "descricao",
                    ],
                  },
                  scopeObjectives: {
                    type: "object",
                    properties: {
                      areasFoco: {
                        type: "array",
                        items: { type: "string" },
                        minItems: 3,
                        maxItems: 4,
                      },
                      prioridades: {
                        type: "array",
                        items: { type: "string" },
                        minItems: 3,
                        maxItems: 4,
                      },
                      objetivosEspecificos: {
                        type: "array",
                        items: { type: "string" },
                        minItems: 3,
                        maxItems: 4,
                      },
                      dataInicio: { type: "string" },
                      dataFimPrevista: { type: "string" },
                    },
                    required: [
                      "areasFoco",
                      "prioridades",
                      "objetivosEspecificos",
                      "dataInicio",
                      "dataFimPrevista",
                    ],
                  },
                  executionBlocks: {
                    type: "array",
                    minItems: 2,
                    maxItems: 5,
                    items: {
                      type: "object",
                      properties: {
                        name: { type: "string", description: "Block name (max 5 words)" },
                        tasks: {
                          type: "array",
                          minItems: 2,
                          maxItems: 6,
                          items: {
                            type: "object",
                            properties: {
                              templateAgentId: {
                                type: "string",
                                description:
                                  "Real agent id from the catalog, or empty string for a custom task",
                              },
                              name: { type: "string" },
                              description: { type: "string" },
                            },
                            required: ["templateAgentId", "name"],
                          },
                        },
                      },
                      required: ["name", "tasks"],
                    },
                  },
                },
                required: [
                  "basicInfo",
                  "scopeObjectives",
                  "executionBlocks",
                ],
              },
            },
          },
        ],
        tool_choice: {
          type: "function",
          function: { name: "generate_project_data" },
        },
      }),
    });

    clearTimeout(timeoutId);

    if (!response.ok) {
      const errorText = await response.text();
      console.error("OpenAI API error:", response.status, errorText);

      if (response.status === 429) {
        return new Response(
          JSON.stringify({
            error: "Too many requests. Please wait a moment and try again.",
          }),
          {
            status: 429,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          }
        );
      }
      if (response.status === 401) {
        return new Response(
          JSON.stringify({ error: "AI service configuration error." }),
          {
            status: 500,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          }
        );
      }

      throw new Error(`OpenAI API error: ${response.status}`);
    }

    const data = await response.json();
    const toolCall = data.choices?.[0]?.message?.tool_calls?.[0];
    if (!toolCall || toolCall.function.name !== "generate_project_data") {
      throw new Error("Invalid AI response format");
    }

    const projectData = JSON.parse(toolCall.function.arguments);

    // Enrich tasks with agent metadata (color, icon, etc.) from the catalog
    const agentMap = new Map<string, any>();
    (agents || []).forEach((a: any) => agentMap.set(a.id, a));

    const enrichedBlocks = (projectData.executionBlocks || []).map((b: any) => ({
      name: b.name,
      tasks: (b.tasks || []).map((t: any) => {
        const agent = t.templateAgentId ? agentMap.get(t.templateAgentId) : null;
        // If the agent id is unknown, fall back to a custom task
        if (t.templateAgentId && !agent) {
          return {
            templateAgentId: "",
            name: t.name,
            description: t.description,
            isPlus: false,
            hasAgent: false,
            isExternal: false,
          };
        }
        return {
          templateAgentId: agent?.id || "",
          name: t.name || agent?.name,
          description: t.description || agent?.description || undefined,
          isPlus: agent?.is_plus || false,
          hasAgent: !!agent,
          isExternal: agent?.agent_type === "external",
          color: agent?.color || undefined,
          icon: agent?.icon || undefined,
        };
      }),
    }));

    projectData.structure = { executionBlocks: enrichedBlocks };

    return new Response(JSON.stringify({ success: true, data: projectData }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("Error generating project data:", error);

    if (error instanceof Error && error.name === "AbortError") {
      return new Response(
        JSON.stringify({
          error: "Request timed out. Please try again with a simpler description.",
        }),
        {
          status: 408,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    }

    return new Response(
      JSON.stringify({
        error: error instanceof Error ? error.message : "Failed to generate project data",
      }),
      {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  }
});
