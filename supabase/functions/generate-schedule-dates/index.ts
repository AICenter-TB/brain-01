import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "https://brain.thebakery.com",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { projectName, projectDescription, deliverables, tasks } = await req.json();

    if (!deliverables || deliverables.length === 0) {
      return new Response(
        JSON.stringify({ error: "No deliverables provided." }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) {
      throw new Error("LOVABLE_API_KEY is not configured");
    }

    // Montar contexto das tasks por deliverable
    const structureText = deliverables.map((d: any) => {
      const dTasks = (tasks || []).filter((t: any) => t.deliverableId === d.id);
      const taskLines = dTasks.map((t: any, i: number) => 
        `      ${i + 1}. Task "${t.name}" (id: ${t.id})${t.description ? ` — ${t.description}` : ''}`
      ).join("\n");
      return `  Deliverable: "${d.name}" (id: ${d.id})\n    Tasks:\n${taskLines}`;
    }).join("\n\n");

    const today = new Date();
    const todayStr = today.toISOString().split('T')[0];

    const systemPrompt = `You are an expert project manager specializing in project scheduling and timeline planning.

Given a project and its deliverables/tasks structure, generate realistic start and end dates for EVERY task.

Rules:
1. Today's date is ${todayStr}. The project starts in approximately 1 week from today.
2. Tasks within the same deliverable should be scheduled SEQUENTIALLY (one after another), with slight overlaps allowed for parallel work.
3. Different deliverables CAN run in parallel if they are independent.
4. Each task should have a realistic duration based on its name/description (typically 1-4 weeks each).
5. Consider dependencies: research tasks come before analysis tasks, analysis before strategy, strategy before implementation.
6. The total project timeline should be realistic (typically 2-6 months depending on complexity).
7. Return dates in YYYY-MM-DD format.
8. You MUST return a date for EVERY task ID provided.`;

    const userPrompt = `Project: "${projectName || 'Untitled Project'}"
Description: ${projectDescription || 'No description provided'}

Structure:
${structureText}

Generate start_date and end_date for every task listed above.`;

    const response = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-2.5-flash",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
        tools: [
          {
            type: "function",
            function: {
              name: "set_task_dates",
              description: "Set start and end dates for all project tasks",
              parameters: {
                type: "object",
                properties: {
                  taskDates: {
                    type: "array",
                    items: {
                      type: "object",
                      properties: {
                        taskId: { type: "string", description: "The task ID" },
                        startDate: { type: "string", description: "Start date in YYYY-MM-DD format" },
                        endDate: { type: "string", description: "End date in YYYY-MM-DD format" },
                      },
                      required: ["taskId", "startDate", "endDate"],
                      additionalProperties: false,
                    },
                  },
                },
                required: ["taskDates"],
                additionalProperties: false,
              },
            },
          },
        ],
        tool_choice: { type: "function", function: { name: "set_task_dates" } },
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error("AI gateway error:", response.status, errorText);

      if (response.status === 429) {
        return new Response(
          JSON.stringify({ error: "Rate limit exceeded. Please try again shortly." }),
          { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      if (response.status === 402) {
        return new Response(
          JSON.stringify({ error: "AI credits exhausted. Please add credits." }),
          { status: 402, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      throw new Error(`AI gateway error: ${response.status}`);
    }

    const data = await response.json();
    const toolCall = data.choices?.[0]?.message?.tool_calls?.[0];

    if (!toolCall || toolCall.function.name !== "set_task_dates") {
      throw new Error("Invalid AI response format");
    }

    const result = JSON.parse(toolCall.function.arguments);

    return new Response(
      JSON.stringify({ success: true, taskDates: result.taskDates }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (error) {
    console.error("Error generating schedule dates:", error);
    return new Response(
      JSON.stringify({ error: error instanceof Error ? error.message : "Failed to generate schedule dates" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
