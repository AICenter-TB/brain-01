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

  // PDFKit compatível com Deno
  const PDFDocument = (await import('https://esm.sh/pdfkit@0.13.0')).default;
  const doc = new PDFDocument();
  const chunks: Uint8Array[] = [];

  doc.on('data', (chunk: Uint8Array) => chunks.push(chunk));
  const pdfPromise = new Promise<Uint8Array>((resolve) => {
    doc.on('end', () => {
      const total = chunks.reduce((acc, chunk) => acc + chunk.length, 0);
      const buffer = new Uint8Array(total);
      let offset = 0;
      for (const chunk of chunks) {
        buffer.set(chunk, offset);
        offset += chunk.length;
      }
      resolve(buffer);
    });
  });

  const title = `${agentName} Analysis Report`;
  doc.fontSize(20).text(title, { align: 'center' });
  doc.moveDown();
  doc.fontSize(12).text(`Generated on: ${new Date().toLocaleDateString('pt-BR')}`);
  if (projectName || clientName) {
    doc.moveDown();
    doc.fontSize(11);
    if (projectName) doc.text(`Project: ${projectName}`);
    if (clientName) doc.text(`Client: ${clientName}`);
  }
  doc.moveDown(2);
  doc.fontSize(11).text(content, { align: 'left' });
  doc.end();

  const pdfBuffer = await pdfPromise;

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