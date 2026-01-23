/**
 * GENERATE-AGENT-PDF - Geração de PDF no backend
 *
 * Motivo:
 * - Em modo keyless, o frontend pode não ter sessão Supabase nativa válida,
 *   causando erros de RLS no Storage ao tentar upload direto.
 * - Aqui validamos sessão opaca (x-opaque-token + x-csrf-token) e usamos
 *   supabaseUser (JWT real) para que o RLS seja aplicado corretamente.
 */

import {
  createEntityHandler,
  validateRequiredFields,
  type RequestContext,
} from '../_shared/baseHandler.ts';
import {
  createErrorResponse,
  createSuccessResponse,
  secureLog,
  truncateString,
} from '../_shared/security.ts';

function slugifyFilename(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9\-]/g, '');
}

async function gerarPdf(context: RequestContext): Promise<Response> {
  const { supabaseUser, userId, body } = context;

  const validation = validateRequiredFields(body, ['project_id', 'agent_id', 'agent_name', 'content', 'message_id']);
  if (!validation.valid) {
    return createErrorResponse(`Campos obrigatórios faltando: ${validation.missing.join(', ')}`, 400);
  }

  const projectId = body.project_id as string;
  const agentId = body.agent_id as string;
  const agentName = truncateString(body.agent_name as string, 120);
  const content = truncateString(body.content as string, 200000);
  const messageId = body.message_id as string;
  const projectName = body.project_name ? truncateString(body.project_name as string, 200) : undefined;
  const clientName = body.client_name ? truncateString(body.client_name as string, 200) : undefined;

  secureLog('generate-agent-pdf: gerando PDF', { userId, projectId, agentId });

  // pdf-lib compatível com Deno (não usa fs do Node)
  const { PDFDocument, StandardFonts, rgb } = await import('https://esm.sh/pdf-lib@1.17.1');

  const pdfDoc = await PDFDocument.create();
  const helvetica = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const helveticaBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const pageWidth = 595.28; // A4
  const pageHeight = 841.89;
  const margin = 50;
  const lineHeight = 14;
  const maxWidth = pageWidth - margin * 2;

  // Função para quebrar texto em linhas
  function wrapText(text: string, font: typeof helvetica, fontSize: number, maxW: number): string[] {
    const words = text.split(' ');
    const lines: string[] = [];
    let currentLine = '';

    for (const word of words) {
      const testLine = currentLine ? `${currentLine} ${word}` : word;
      const testWidth = font.widthOfTextAtSize(testLine, fontSize);
      if (testWidth > maxW && currentLine) {
        lines.push(currentLine);
        currentLine = word;
      } else {
        currentLine = testLine;
      }
    }
    if (currentLine) lines.push(currentLine);
    return lines;
  }

  // Divide o conteúdo em parágrafos
  const paragraphs = content.split('\n');
  let page = pdfDoc.addPage([pageWidth, pageHeight]);
  let y = pageHeight - margin;

  // Título
  const title = `${agentName} Analysis Report`;
  page.drawText(title, { x: margin, y, size: 18, font: helveticaBold, color: rgb(0, 0, 0) });
  y -= 30;

  // Data
  page.drawText(`Generated on: ${new Date().toLocaleDateString('pt-BR')}`, { x: margin, y, size: 10, font: helvetica });
  y -= 16;

  // Projeto/Cliente
  if (projectName) {
    page.drawText(`Project: ${projectName}`, { x: margin, y, size: 10, font: helvetica });
    y -= 14;
  }
  if (clientName) {
    page.drawText(`Client: ${clientName}`, { x: margin, y, size: 10, font: helvetica });
    y -= 14;
  }
  y -= 20;

  // Conteúdo
  for (const para of paragraphs) {
    if (!para.trim()) {
      y -= lineHeight;
      continue;
    }
    const lines = wrapText(para, helvetica, 10, maxWidth);
    for (const line of lines) {
      if (y < margin + lineHeight) {
        page = pdfDoc.addPage([pageWidth, pageHeight]);
        y = pageHeight - margin;
      }
      page.drawText(line, { x: margin, y, size: 10, font: helvetica, color: rgb(0, 0, 0) });
      y -= lineHeight;
    }
    y -= 4; // espaço entre parágrafos
  }

  const pdfBuffer = await pdfDoc.save();

  const datePart = new Date().toISOString().split('T')[0];
  const safeAgent = slugifyFilename(agentName) || 'agent';
  const filename = `${safeAgent}-analysis-${datePart}-${Date.now()}.pdf`;

  const { error: uploadError } = await supabaseUser.storage
    .from('agent-documents')
    .upload(filename, pdfBuffer, { contentType: 'application/pdf', upsert: false });

  if (uploadError) {
    secureLog('generate-agent-pdf: erro upload storage', { error: uploadError.message });
    return createErrorResponse(uploadError.message, 400);
  }

  const { data: publicUrlData } = supabaseUser.storage.from('agent-documents').getPublicUrl(filename);
  const publicUrl = publicUrlData.publicUrl;

  const { data: docRow, error: docError } = await supabaseUser
    .from('agent_documents')
    .insert({
      project_id: projectId,
      agent_id: agentId,
      title: `${agentName} - ${new Date().toLocaleDateString('pt-BR')}`,
      content,
      document_type: 'pdf',
      status: 'generated',
      metadata: {
        agent_name: agentName,
        generated_at: new Date().toISOString(),
        message_id: messageId,
        file_url: publicUrl,
        file_path: filename,
        content_preview: content.substring(0, 500),
      },
    })
    .select()
    .single();

  if (docError || !docRow) {
    secureLog('generate-agent-pdf: erro insert agent_documents', { error: docError?.message || 'unknown' });
    return createErrorResponse('Erro ao salvar documento', 500);
  }

  // Notificação para PM/PO (se existir)
  let approvalRequested = false;
  const { data: projectData } = await supabaseUser
    .from('projects')
    .select('pm_po_id, user_id')
    .eq('id', projectId)
    .single();

  if (projectData?.pm_po_id) {
    const { error: notifError } = await supabaseUser
      .from('document_notifications')
      .insert({
        project_id: projectId,
        document_id: docRow.id,
        sender_id: projectData.user_id,
        recipient_id: projectData.pm_po_id,
        notification_type: 'approval_request',
        status: 'pending',
      });

    if (!notifError) approvalRequested = true;
  }

  // Registrar log de geração de documento
  try {
    const { data: profileData } = await supabaseUser
      .from('profiles')
      .select('email')
      .eq('id', userId)
      .single();

    await supabaseUser.from('auth_logs').insert({
      user_id: userId,
      email: profileData?.email || 'unknown',
      event_type: 'document_generated',
      user_agent: `Agent: ${agentName}`,
      ip_address: null,
    });
  } catch (logErr) {
    secureLog('generate-agent-pdf: erro ao registrar log', { error: (logErr as Error)?.message });
  }

  return createSuccessResponse({
    document_id: docRow.id,
    file_url: publicUrl,
    filename,
    approval_requested: approvalRequested,
  });
}

const handler = createEntityHandler({
  entityName: 'generate-agent-pdf',
  handlers: {
    gerar: gerarPdf,
  },
});

Deno.serve(handler);