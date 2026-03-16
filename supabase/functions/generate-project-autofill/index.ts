import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.3";

const corsHeaders = {
  "Access-Control-Allow-Origin": "https://brain.thebakery.com",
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

    // ═══════════════════════════════════════════
    // Buscar estrutura completa do AI Center
    // ═══════════════════════════════════════════
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabaseAdmin = createClient(supabaseUrl, supabaseKey);

    // 1. Metodologias
    const { data: methodologies } = await supabaseAdmin
      .from("methodologies")
      .select("id, name, description, color, icon, icon_url, order_index")
      .order("order_index", { ascending: true });

    // 2. Deliverables (stage_categories)
    const { data: categories } = await supabaseAdmin
      .from("stage_categories")
      .select("id, name, description, color, icon, icon_url, methodology_id, order_index")
      .order("order_index", { ascending: true });

    // 3. Stages (ligação entre category e agent)
    const { data: stages } = await supabaseAdmin
      .from("stages")
      .select("id, name, category_id, agent_id, order_index")
      .order("order_index", { ascending: true });

    // 4. Stage agents
    const stageIds = stages?.map((s: any) => s.id) || [];
    const { data: stageAgents } = stageIds.length > 0
      ? await supabaseAdmin
          .from("stage_agents")
          .select("id, stage_id, agent_id, order_index")
          .in("stage_id", stageIds)
          .order("order_index", { ascending: true })
      : { data: [] };

    // 5. Agents
    const { data: agents } = await supabaseAdmin
      .from("agents")
      .select("id, name, description, icon, icone_url, color, is_plus, status")
      .eq("status", "available");

    // ═══════════════════════════════════════════
    // Montar catálogo para contexto da IA
    // ═══════════════════════════════════════════
    const catalogText = (methodologies || []).map((m: any) => {
      const methDeliverables = (categories || []).filter((c: any) => c.methodology_id === m.id);
      const delivLines = methDeliverables.map((c: any) => {
        // Pegar tasks deste deliverable
        const catStages = (stages || []).filter((s: any) => s.category_id === c.id);
        const taskNames: string[] = [];
        catStages.forEach((st: any) => {
          const sAgents = (stageAgents || []).filter((sa: any) => sa.stage_id === st.id);
          if (sAgents.length > 0) {
            sAgents.forEach((sa: any) => {
              const agent = (agents || []).find((a: any) => a.id === sa.agent_id);
              if (agent) taskNames.push(agent.name);
            });
          } else if (st.agent_id) {
            const agent = (agents || []).find((a: any) => a.id === st.agent_id);
            if (agent) taskNames.push(agent.name);
          }
        });
        return `    - Deliverable: "${c.name}" (id: ${c.id}) → Tasks: [${taskNames.join(", ")}]`;
      }).join("\n");
      return `  Methodology: "${m.name}" (id: ${m.id})\n${delivLines}`;
    }).join("\n\n");

    // Standalone deliverables
    const standaloneDeliverables = (categories || []).filter((c: any) => !c.methodology_id);
    const standaloneText = standaloneDeliverables.length > 0
      ? "\n\nStandalone Deliverables (no methodology):\n" + standaloneDeliverables.map((c: any) => `  - "${c.name}" (id: ${c.id})`).join("\n")
      : "";

    const today = new Date();
    const startDate = new Date(today);
    startDate.setDate(today.getDate() + 7);
    const endDate = new Date(startDate);
    endDate.setMonth(endDate.getMonth() + 3);

    const systemPrompt = `You are an expert project manager and consultant. Based on the user's project description, you will generate project structure data AND select the most relevant methodologies, deliverables, and tasks from the available catalog.

Here is the available catalog of methodologies, deliverables, and tasks:

${catalogText}${standaloneText}

IMPORTANT INSTRUCTIONS:
1. Generate basic info (name, description, client, sector).
2. From the catalog above, select ALL methodologies that are relevant for this project.
3. For each selected methodology, select ALL deliverables that apply.
4. For each selected deliverable, select ALL tasks/agents that apply.
5. Return REAL IDs from the catalog. Do NOT invent IDs.
6. If the project description is vague, select the most comprehensive set of methodologies/deliverables.

Today's date: ${today.toISOString().split('T')[0]}
Suggested start date: ${startDate.toISOString().split('T')[0]}
Suggested end date: ${endDate.toISOString().split('T')[0]}`;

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
          { role: "user", content: `Generate project data and select relevant methodologies/deliverables/tasks for: ${projectDescription}` }
        ],
        tools: [
          {
            type: "function",
            function: {
              name: "generate_project_data",
              description: "Generate project data and select relevant catalog items",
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
                      areasFoco: { type: "array", items: { type: "string" }, minItems: 3, maxItems: 4 },
                      prioridades: { type: "array", items: { type: "string" }, minItems: 3, maxItems: 4 },
                      objetivosEspecificos: { type: "array", items: { type: "string" }, minItems: 3, maxItems: 4 },
                      dataInicio: { type: "string" },
                      dataFimPrevista: { type: "string" }
                    },
                    required: ["areasFoco", "prioridades", "objetivosEspecificos", "dataInicio", "dataFimPrevista"]
                  },
                  selectedMethodologyIds: {
                    type: "array",
                    items: { type: "string" },
                    description: "Array of methodology IDs from the catalog to select"
                  },
                  selectedDeliverableIds: {
                    type: "array",
                    items: { type: "string" },
                    description: "Array of deliverable (stage_category) IDs from the catalog to select"
                  }
                },
                required: ["basicInfo", "scopeObjectives", "selectedMethodologyIds", "selectedDeliverableIds"]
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
        return new Response(
          JSON.stringify({ error: "AI service configuration error." }),
          { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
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

    // ═══════════════════════════════════════════
    // Enriquecer resposta com dados completos do catálogo
    // ═══════════════════════════════════════════
    const selectedMethIds: string[] = projectData.selectedMethodologyIds || [];
    const selectedDelivIds: string[] = projectData.selectedDeliverableIds || [];

    // Construir deliverables completos
    const enrichedDeliverables = selectedDelivIds
      .map((catId: string) => {
        const cat = (categories || []).find((c: any) => c.id === catId);
        if (!cat) return null;
        return {
          templateCategoryId: cat.id,
          methodologyId: cat.methodology_id || '',
          name: cat.name,
          description: cat.description || undefined,
          color: cat.color || undefined,
          icon: cat.icon || undefined,
          iconUrl: cat.icon_url || undefined,
        };
      })
      .filter(Boolean);

    // Construir tasks (agents) para os deliverables selecionados
    const enrichedTasks: any[] = [];
    selectedDelivIds.forEach((catId: string) => {
      const catStages = (stages || []).filter((s: any) => s.category_id === catId);
      catStages.forEach((stage: any) => {
        const sAgents = (stageAgents || []).filter((sa: any) => sa.stage_id === stage.id);
        if (sAgents.length > 0) {
          sAgents.forEach((sa: any) => {
            const agent = (agents || []).find((a: any) => a.id === sa.agent_id);
            if (agent) {
              enrichedTasks.push({
                templateStageId: stage.id,
                templateAgentId: agent.id,
                templateCategoryId: catId,
                name: agent.name,
                description: agent.description || undefined,
                isPlus: agent.is_plus,
                color: agent.color || undefined,
                icon: agent.icon || undefined,
                orderIndex: sa.order_index,
              });
            }
          });
        } else if (stage.agent_id) {
          const agent = (agents || []).find((a: any) => a.id === stage.agent_id);
          if (agent) {
            enrichedTasks.push({
              templateStageId: stage.id,
              templateAgentId: agent.id,
              templateCategoryId: catId,
              name: agent.name,
              description: agent.description || undefined,
              isPlus: agent.is_plus,
              color: agent.color || undefined,
              icon: agent.icon || undefined,
              orderIndex: stage.order_index || 0,
            });
          }
        }
      });
    });

    // Adicionar dados enriquecidos à resposta
    projectData.structure = {
      methodologyIds: selectedMethIds,
      deliverables: enrichedDeliverables,
      tasks: enrichedTasks,
    };

    return new Response(
      JSON.stringify({ success: true, data: projectData }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );

  } catch (error) {
    console.error("Error generating project data:", error);
    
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
