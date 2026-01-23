/**
 * PROJECT-CHAT - Edge Function para chat com assistente de projetos
 * 
 * Migrado para suportar arquitetura Keyless:
 * - Aceita chamadas via baseHandler (action: 'enviar')
 * - Mantém compatibilidade com chamadas diretas
 * - Valida tokens opacos quando disponíveis
 */

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.56.0';
import { 
  getAllSecurityHeaders, 
  createOptionsResponse, 
  createErrorResponse,
  createSuccessResponse,
  secureLog 
} from '../_shared/security.ts';
import {
  createEntityHandler,
  type RequestContext,
} from '../_shared/baseHandler.ts';

/**
 * Handler para envio de mensagem no chat
 */
async function handleEnviar(context: RequestContext): Promise<Response> {
  const { body } = context;
  const { messages, projectData } = body;
  
  return await processChat(messages, projectData);
}

/**
 * Processa a conversa com o assistente IA
 */
async function processChat(messages: any[], projectData: any): Promise<Response> {
  const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
  if (!LOVABLE_API_KEY) {
    return createErrorResponse("LOVABLE_API_KEY is not configured", 500);
  }

  secureLog('Project chat request', { 
    projectName: projectData?.nome, 
    messagesCount: messages?.length 
  });

  // Build project context from data
  const projectContext = `
You are a project management assistant helping supervisors analyze project details.

Project Information:
- Name: ${projectData?.nome || 'N/A'}
- Client: ${projectData?.cliente || 'N/A'}
- Type: ${projectData?.tipo_projeto || 'N/A'}
- Status: ${projectData?.status || 'N/A'}
- Description: ${projectData?.descricao || 'N/A'}
- Created: ${projectData?.created_at || 'N/A'}

${projectData?.project_stages?.length > 0 ? `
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

${projectData?.project_objectives?.length > 0 ? `
Objectives:
${projectData.project_objectives.map((obj: any, i: number) => `${i + 1}. ${obj.objetivo}`).join('\n')}
` : ''}

${projectData?.project_team_members?.length > 0 ? `
Team Members (${projectData.project_team_members.length} total):
${projectData.project_team_members.map((member: any) => `- ${member.nome} (${member.cargo}) - ${member.papel}`).join('\n')}
` : ''}

${projectData?.project_priorities?.length > 0 ? `
Priorities: ${projectData.project_priorities.map((p: any) => p.prioridade).join(', ')}
` : ''}

${projectData?.project_scope_areas?.length > 0 ? `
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

  try {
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
        stream: false, // Desabilita streaming para compatibilidade com entityApi
      }),
    });

    if (!response.ok) {
      if (response.status === 429) {
        return createErrorResponse("Rate limits exceeded, please try again later.", 429);
      }
      if (response.status === 402) {
        return createErrorResponse("Payment required, please add funds to your Lovable AI workspace.", 402);
      }
      const errorText = await response.text();
      secureLog("AI gateway error", { status: response.status });
      return createErrorResponse("AI gateway error", 500);
    }

    const data = await response.json();
    const content = data.choices?.[0]?.message?.content || 'Unable to generate response.';
    
    return createSuccessResponse({ content, response: content });
  } catch (error) {
    secureLog("Project chat error", { error: error instanceof Error ? error.message : "Unknown" });
    return createErrorResponse(
      error instanceof Error ? error.message : "Unknown error",
      500
    );
  }
}

// Handler principal com suporte a entityApi
const handler = createEntityHandler({
  entityName: 'project-chat',
  handlers: {
    enviar: handleEnviar,
  },
});

Deno.serve(handler);