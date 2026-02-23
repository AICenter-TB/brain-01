import "https://deno.land/x/xhr@0.1.0/mod.ts";
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { 
  getAllSecurityHeaders, 
  createOptionsResponse, 
  createErrorResponse,
  validateRequiredFields,
  secureLog 
} from '../_shared/security.ts';

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return createOptionsResponse();
  }

  try {
    const requestBody = await req.json();
    const { description, projectName, clientName, sectorName } = requestBody;

    const validation = validateRequiredFields(requestBody, ['description']);
    if (!validation.valid) {
      return createErrorResponse(`Campos obrigatórios ausentes: ${validation.missingFields.join(', ')}`, 400);
    }

    const OPENAI_API_KEY = Deno.env.get('OPENAI_API_KEY');
    if (!OPENAI_API_KEY) {
      throw new Error('Missing OPENAI_API_KEY');
    }

    secureLog('Refine project description request', { hasProjectName: !!projectName });

    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${OPENAI_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'gpt-4o-mini',
        messages: [
          {
            role: 'system',
            content: `You are a professional project description writer. Your task is to refine and improve project descriptions to be clear, professional, well-structured, and comprehensive.

Guidelines:
- Keep the core intent and meaning of the original text
- Improve clarity, grammar, and professional tone
- Structure the text with clear sections if needed
- Add relevant context where helpful
- Keep it concise but comprehensive
- Write in the SAME LANGUAGE as the original text
- Do NOT add fictional details or data not present in the original
- Maximum 500 words

${projectName ? `Project Name: ${projectName}` : ''}
${clientName ? `Client: ${clientName}` : ''}
${sectorName ? `Industry/Sector: ${sectorName}` : ''}`
          },
          {
            role: 'user',
            content: `Please refine this project description:\n\n${description}`
          }
        ],
        temperature: 0.7,
        max_tokens: 1000,
      }),
    });

    if (!response.ok) {
      if (response.status === 429) {
        return createErrorResponse('Rate limit exceeded. Please try again later.', 429);
      }
      secureLog('OpenAI API error', { status: response.status });
      throw new Error('Failed to generate refined description');
    }

    const data = await response.json();
    const refinedDescription = data.choices[0].message.content;

    return new Response(
      JSON.stringify({ refinedDescription }),
      { headers: { ...getAllSecurityHeaders(), 'Content-Type': 'application/json' } }
    );
  } catch (error) {
    secureLog('Error in refine-project-description', { error: error instanceof Error ? error.message : 'Unknown' });
    return createErrorResponse('An error occurred while refining the description', 500);
  }
});
