/**
 * STAGE-REQUESTS-API - Edge Function para gerenciamento de Stage Completion Requests
 * 
 * Segue o padrão de Função Única por Entidade:
 * - Todas as operações via 'action' no body
 * - Validação de tokens opacos e CSRF
 * - RLS via cliente autenticado
 */

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.56.0';
import {
  getAllSecurityHeaders,
  createErrorResponse,
  createSuccessResponse,
  createOptionsResponse,
  secureLog,
} from '../_shared/security.ts';
import {
  createEntityHandler,
  validateRequiredFields,
  isValidUUID,
  type RequestContext,
} from '../_shared/baseHandler.ts';
import {
  ensureProjectFolder,
  ensureDeliverableTaskFolder,
  getSharePointAccessToken,
  uploadFileToSharePoint,
} from '../_shared/sharepointHelper.ts';

// ============= HELPERS =============

/**
 * Converte Markdown para texto limpo para documentos enviados ao SharePoint
 */
function markdownToCleanText(md: string): string {
  return md
    .replace(/^#{1,6}\s+(.+)$/gm, '$1')
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/__(.+?)__/g, '$1')
    .replace(/(?<!\*)\*(?!\*)(.+?)(?<!\*)\*(?!\*)/g, '$1')
    .replace(/~~(.+?)~~/g, '$1')
    .replace(/`(.+?)`/g, '$1')
    .replace(/```[\s\S]*?```/g, (match) => match.replace(/```\w*\n?/g, '').replace(/```/g, '').trim())
    .replace(/\[(.+?)\]\(.+?\)/g, '$1')
    .replace(/!\[.*?\]\(.+?\)/g, '')
    .replace(/^>\s+/gm, '')
    .replace(/^[-*_]{3,}$/gm, '')
    .replace(/^[\s]*[-*+]\s+/gm, '• ')
    .replace(/^[\s]*\d+\.\s+/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

// ============= HANDLERS =============

/**
 * Lista todas as stage completion requests
 */
async function listarRequests(context: RequestContext): Promise<Response> {
  const { supabaseUser, body } = context;
  
  let query = supabaseUser
    .from('stage_completion_requests')
    .select(`
      *,
      projects:project_id(nome),
      project_stages:stage_id(nome, descricao),
      agents:agent_id(name, icon, color),
      agent_documents:document_id(title, content)
    `)
    .order('created_at', { ascending: false });
  
  // Filtro por projeto se fornecido
  if (body.project_id && isValidUUID(body.project_id)) {
    query = query.eq('project_id', body.project_id);
  }
  
  // Filtro por status se fornecido
  if (body.status) {
    query = query.eq('status', body.status);
  }
  
  const { data, error } = await query;

  if (error) {
    secureLog('stage-requests-api: Erro ao listar requests', { error: error.message });
    return createErrorResponse('Erro ao listar stage completion requests', 500);
  }

  return createSuccessResponse({ requests: data });
}

/**
 * Aprova uma stage completion request
 */
async function aprovarRequest(context: RequestContext): Promise<Response> {
  const { supabaseUser, userId, body } = context;
  
  if (!body.id || !isValidUUID(body.id)) {
    return createErrorResponse('ID da request inválido', 400);
  }

  // Busca a request para obter detalhes
  const { data: request, error: fetchError } = await supabaseUser
    .from('stage_completion_requests')
    .select('*, project_stages:stage_id(id)')
    .eq('id', body.id)
    .single();

  if (fetchError || !request) {
    return createErrorResponse('Request não encontrada', 404);
  }

  // Atualiza o status da request
  const { error: requestError } = await supabaseUser
    .from('stage_completion_requests')
    .update({
      status: 'approved',
      approved_by: userId,
      approved_at: new Date().toISOString(),
    })
    .eq('id', body.id);

  if (requestError) {
    secureLog('stage-requests-api: Erro ao aprovar request', { error: requestError.message });
    return createErrorResponse('Erro ao aprovar request', 500);
  }

  // Marca o stage como completado
  if (request.stage_id) {
    const { error: stageError } = await supabaseUser
      .from('project_stages')
      .update({
        status: 'completed',
        completed_at: new Date().toISOString(),
      })
      .eq('id', request.stage_id);

    if (stageError) {
      secureLog('stage-requests-api: Erro ao atualizar stage', { error: stageError.message });
    }
  }

  // Cria notificação de aprovação para o solicitante
  if (request.requested_by) {
    const { error: notifError } = await supabaseUser
      .from('document_notifications')
      .insert({
        project_id: request.project_id,
        document_id: request.document_id,
        sender_id: userId,
        recipient_id: request.requested_by,
        notification_type: 'approval_response',
        status: 'approved'
      });

    if (notifError) {
      secureLog('stage-requests-api: Erro ao criar notificação', { error: notifError.message });
    }
  }

  secureLog('stage-requests-api: Request aprovada', { requestId: body.id });
  return createSuccessResponse({ message: 'Stage completion request aprovada com sucesso' });
}

/**
 * Rejeita uma stage completion request
 */
async function rejeitarRequest(context: RequestContext): Promise<Response> {
  const { supabaseUser, userId, body } = context;
  
  if (!body.id || !isValidUUID(body.id)) {
    return createErrorResponse('ID da request inválido', 400);
  }

  if (!body.reason || typeof body.reason !== 'string' || !body.reason.trim()) {
    return createErrorResponse('Motivo da rejeição é obrigatório', 400);
  }

  // Busca a request para obter detalhes
  const { data: request, error: fetchError } = await supabaseUser
    .from('stage_completion_requests')
    .select('*')
    .eq('id', body.id)
    .single();

  if (fetchError || !request) {
    return createErrorResponse('Request não encontrada', 404);
  }

  // Atualiza o status da request
  const { error: requestError } = await supabaseUser
    .from('stage_completion_requests')
    .update({
      status: 'rejected',
      approved_by: userId,
      approved_at: new Date().toISOString(),
      rejection_reason: body.reason.trim(),
    })
    .eq('id', body.id);

  if (requestError) {
    secureLog('stage-requests-api: Erro ao rejeitar request', { error: requestError.message });
    return createErrorResponse('Erro ao rejeitar request', 500);
  }

  // Cria notificação de rejeição para o solicitante
  if (request.requested_by) {
    const { error: notifError } = await supabaseUser
      .from('document_notifications')
      .insert({
        project_id: request.project_id,
        document_id: request.document_id,
        sender_id: userId,
        recipient_id: request.requested_by,
        notification_type: 'approval_response',
        status: 'rejected',
        rejection_reason: body.reason.trim()
      });

    if (notifError) {
      secureLog('stage-requests-api: Erro ao criar notificação', { error: notifError.message });
    }
  }

  secureLog('stage-requests-api: Request rejeitada', { requestId: body.id });
  return createSuccessResponse({ message: 'Stage completion request rejeitada' });
}

/**
 * Lista aprovações de documentos pendentes
 */
async function listarAprovacoes(context: RequestContext): Promise<Response> {
  const { supabaseUser, body } = context;
  
  if (!body.project_id || !isValidUUID(body.project_id)) {
    return createErrorResponse('ID do projeto inválido', 400);
  }

  const { data, error } = await supabaseUser
    .from('document_notifications')
    .select(`
      *,
      agent_documents!inner(
        id,
        title,
        content,
        metadata,
        agent_id,
        agents(name, icon, color)
      )
    `)
    .eq('project_id', body.project_id)
    .eq('notification_type', 'approval_request')
    .eq('status', 'pending')
    .order('created_at', { ascending: false });

  if (error) {
    secureLog('stage-requests-api: Erro ao listar aprovações', { error: error.message });
    return createErrorResponse('Erro ao listar aprovações de documentos', 500);
  }

  // Fetch sender profiles
  const senderIds = [...new Set(data?.map((d: any) => d.sender_id).filter(Boolean) || [])];
  let senderProfiles: Record<string, any> = {};
  
  if (senderIds.length > 0) {
    const { data: profiles } = await supabaseUser
      .from('profiles')
      .select('id, display_name, email')
      .in('id', senderIds);
    
    if (profiles) {
      senderProfiles = Object.fromEntries(
        profiles.map((p: any) => [p.id, p])
      );
    }
  }

  const dataWithProfiles = data?.map((item: any) => ({
    ...item,
    sender_profile: senderProfiles[item.sender_id] || null
  }));

  return createSuccessResponse({ approvals: dataWithProfiles });
}

/**
 * Aprova um documento
 */
async function aprovarDocumento(context: RequestContext): Promise<Response> {
  const { supabaseUser, userId, body } = context;
  
  if (!body.notification_id || !isValidUUID(body.notification_id)) {
    return createErrorResponse('ID da notificação inválido', 400);
  }

  // Busca a notificação
  const { data: notification, error: fetchError } = await supabaseUser
    .from('document_notifications')
    .select('*')
    .eq('id', body.notification_id)
    .single();

  if (fetchError || !notification) {
    return createErrorResponse('Notificação não encontrada', 404);
  }

  // Atualiza notificação
  const { error: notifError } = await supabaseUser
    .from('document_notifications')
    .update({ 
      status: 'approved',
      read_at: new Date().toISOString()
    })
    .eq('id', body.notification_id);

  if (notifError) {
    return createErrorResponse('Erro ao aprovar documento', 500);
  }

  // Atualiza documento
  const { data: docData, error: docError } = await supabaseUser
    .from('agent_documents')
    .update({ status: 'approved' })
    .eq('id', notification.document_id)
    .select('id, title, content, project_id')
    .single();

  if (docError) {
    secureLog('stage-requests-api: Erro ao atualizar documento', { error: docError.message });
  }

  // Upload do documento aprovado para o SharePoint (organizado por deliverable/task)
  if (docData) {
    try {
      const { data: projectData } = await supabaseUser
        .from('projects')
        .select('nome, cliente, sharepoint_folder_id, sharepoint_drive_id')
        .eq('id', docData.project_id)
        .single();

      if (projectData) {
        let driveId = projectData.sharepoint_drive_id;
        let folderId = projectData.sharepoint_folder_id;

        if (!driveId || !folderId) {
          const spResult = await ensureProjectFolder(projectData.nome, projectData.cliente || undefined);
          driveId = spResult.driveId;
          folderId = spResult.projectFolderId;

          await supabaseUser
            .from('projects')
            .update({
              sharepoint_drive_id: driveId,
              sharepoint_folder_id: folderId,
              sharepoint_setup_folder_id: spResult.setupFolderId,
            })
            .eq('id', docData.project_id);
        }

        // Determinar pasta de destino via deliverable/task associados
        let targetFolderId = folderId;

        // Buscar action vinculada ao documento para encontrar deliverable/task
        const { data: actionData } = await supabaseUser
          .from('project_actions')
          .select('stage_id')
          .eq('project_id', docData.project_id)
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle();

        if (actionData?.stage_id) {
          const { data: taskData } = await supabaseUser
            .from('project_tasks')
            .select('id, name, deliverable_id, project_deliverables!inner(id, name)')
            .eq('id', actionData.stage_id)
            .maybeSingle();

          if (taskData && (taskData as any).project_deliverables) {
            const deliverable = (taskData as any).project_deliverables;
            const spFolders = await ensureDeliverableTaskFolder(driveId, folderId, deliverable.name, taskData.name);
            targetFolderId = spFolders.taskFolderId || spFolders.deliverableFolderId;
          }
        }

        // Gerar PDF formatado e fazer upload
        const { PDFDocument: PDFDoc, StandardFonts: StdFonts, rgb: pdfRgb } = await import('https://esm.sh/pdf-lib@1.17.1');
        const pdfDoc = await PDFDoc.create();
        const helvetica = await pdfDoc.embedFont(StdFonts.Helvetica);
        const helveticaBold = await pdfDoc.embedFont(StdFonts.HelveticaBold);
        const pw = 595.28; const ph = 841.89; const pm = 50; const plh = 14; const pmw = pw - pm * 2;

        function wrapPdfText(text: string, font: any, fs: number, mw: number): string[] {
          const words = text.split(' '); const lines: string[] = []; let cur = '';
          for (const w of words) { const t = cur ? `${cur} ${w}` : w; if (font.widthOfTextAtSize(t, fs) > mw && cur) { lines.push(cur); cur = w; } else { cur = t; } }
          if (cur) lines.push(cur); return lines;
        }

        const paragraphs = docData.content.split('\n');
        let pdfPage = pdfDoc.addPage([pw, ph]);
        let py = ph - pm;
        pdfPage.drawText(docData.title.replace(/[^\x00-\x7F\xA0-\xFF]/g, ''), { x: pm, y: py, size: 16, font: helveticaBold, color: pdfRgb(0, 0, 0) });
        py -= 24;
        pdfPage.drawText(`Approved: ${new Date().toLocaleDateString('pt-BR')}`, { x: pm, y: py, size: 10, font: helvetica });
        py -= 24;

        for (const para of paragraphs) {
          if (!para.trim()) { py -= plh; continue; }
          const h1 = para.match(/^#\s+(.+)$/); const h2 = para.match(/^##\s+(.+)$/); const h3 = para.match(/^###\s+(.+)$/);
          const bullet = para.match(/^[\s]*[-*+]\s+(.+)$/);
          let cf = helvetica; let fs = 10; let xo = pm; let lt = para;
          if (h3) { cf = helveticaBold; fs = 12; lt = h3[1]; py -= 6; }
          else if (h2) { cf = helveticaBold; fs = 14; lt = h2[1]; py -= 8; }
          else if (h1) { cf = helveticaBold; fs = 16; lt = h1[1]; py -= 10; }
          else if (bullet) { lt = `•  ${bullet[1]}`; xo = pm + 10; }
          lt = lt.replace(/\*\*(.+?)\*\*/g, '$1').replace(/__(.+?)__/g, '$1').replace(/\*(.+?)\*/g, '$1')
            .replace(/_(.+?)_/g, '$1').replace(/`(.+?)`/g, '$1').replace(/\[(.+?)\]\(.+?\)/g, '$1')
            .replace(/[^\x00-\x7F\xA0-\xFF]/g, '');
          if (/^[-*_]{3,}$/.test(lt.trim())) { py -= 6; continue; }
          const lines = wrapPdfText(lt, cf, fs, pmw - (xo - pm));
          for (const line of lines) {
            if (py < pm + plh) { pdfPage = pdfDoc.addPage([pw, ph]); py = ph - pm; }
            pdfPage.drawText(line, { x: xo, y: py, size: fs, font: cf, color: pdfRgb(0, 0, 0) });
            py -= plh + (fs > 12 ? 4 : 0);
          }
          py -= 2;
        }

        const pdfBytes = await pdfDoc.save();
        const fileName = `${docData.title.replace(/[<>:"/\\|?*]/g, '-')}.pdf`;
        const accessToken = await getSharePointAccessToken();
        await uploadFileToSharePoint(accessToken, driveId, fileName, pdfBytes, targetFolderId);

        secureLog('stage-requests-api: Documento enviado ao SharePoint', { 
          documentId: docData.id, 
          fileName,
          targetFolderId,
        });
      }
    } catch (spError) {
      // Não falhar a aprovação se o SharePoint der erro
      secureLog('stage-requests-api: AVISO - Erro ao enviar doc ao SharePoint (não-crítico)', { 
        error: (spError as Error).message 
      });
    }
  }

  // Cria notificação de resposta
  const { error: responseError } = await supabaseUser
    .from('document_notifications')
    .insert({
      project_id: notification.project_id,
      document_id: notification.document_id,
      sender_id: userId,
      recipient_id: notification.sender_id,
      notification_type: 'approval_response',
      status: 'approved'
    });

  if (responseError) {
    secureLog('stage-requests-api: Erro ao criar notificação de resposta', { error: responseError.message });
  }

  return createSuccessResponse({ message: 'Documento aprovado com sucesso' });
}

/**
 * Rejeita um documento
 */
async function rejeitarDocumento(context: RequestContext): Promise<Response> {
  const { supabaseUser, userId, body } = context;
  
  if (!body.notification_id || !isValidUUID(body.notification_id)) {
    return createErrorResponse('ID da notificação inválido', 400);
  }

  if (!body.reason || typeof body.reason !== 'string' || !body.reason.trim()) {
    return createErrorResponse('Motivo da rejeição é obrigatório', 400);
  }

  // Busca a notificação
  const { data: notification, error: fetchError } = await supabaseUser
    .from('document_notifications')
    .select('*')
    .eq('id', body.notification_id)
    .single();

  if (fetchError || !notification) {
    return createErrorResponse('Notificação não encontrada', 404);
  }

  // Atualiza notificação
  const { error: notifError } = await supabaseUser
    .from('document_notifications')
    .update({ 
      status: 'rejected',
      rejection_reason: body.reason.trim(),
      read_at: new Date().toISOString()
    })
    .eq('id', body.notification_id);

  if (notifError) {
    return createErrorResponse('Erro ao rejeitar documento', 500);
  }

  // Atualiza documento
  const { error: docError } = await supabaseUser
    .from('agent_documents')
    .update({ status: 'rejected' })
    .eq('id', notification.document_id);

  if (docError) {
    secureLog('stage-requests-api: Erro ao atualizar documento', { error: docError.message });
  }

  // Cria notificação de resposta
  const { error: responseError } = await supabaseUser
    .from('document_notifications')
    .insert({
      project_id: notification.project_id,
      document_id: notification.document_id,
      sender_id: userId,
      recipient_id: notification.sender_id,
      notification_type: 'approval_response',
      status: 'rejected',
      rejection_reason: body.reason.trim()
    });

  if (responseError) {
    secureLog('stage-requests-api: Erro ao criar notificação de resposta', { error: responseError.message });
  }

  return createSuccessResponse({ message: 'Documento rejeitado' });
}

/**
 * Aprova um documento diretamente pelo document_id (sem notification_id)
 * e faz upload para o SharePoint
 */
async function aprovarDocumentoDireto(context: RequestContext): Promise<Response> {
  const { supabaseUser, userId, body } = context;

  if (!body.document_id || !isValidUUID(body.document_id)) {
    return createErrorResponse('ID do documento inválido', 400);
  }
  if (!body.project_id || !isValidUUID(body.project_id)) {
    return createErrorResponse('ID do projeto inválido', 400);
  }

  // Atualiza o documento para approved
  const { data: docData, error: docError } = await supabaseUser
    .from('agent_documents')
    .update({ status: 'approved' })
    .eq('id', body.document_id)
    .select('id, title, content, project_id, metadata')
    .single();

  if (docError) {
    secureLog('stage-requests-api: Erro ao aprovar documento direto', { error: docError.message });
    return createErrorResponse('Erro ao aprovar documento', 500);
  }

  // Upload para o SharePoint (organizado por deliverable/task)
  let sharepointUploaded = false;
  try {
    const { data: projectData } = await supabaseUser
      .from('projects')
      .select('nome, cliente, sharepoint_folder_id, sharepoint_drive_id')
      .eq('id', body.project_id)
      .single();

    if (projectData) {
      let driveId = projectData.sharepoint_drive_id;
      let folderId = projectData.sharepoint_folder_id;

      if (!driveId || !folderId) {
        const spResult = await ensureProjectFolder(projectData.nome, projectData.cliente || undefined);
        driveId = spResult.driveId;
        folderId = spResult.projectFolderId;

        await supabaseUser
          .from('projects')
          .update({
            sharepoint_drive_id: driveId,
            sharepoint_folder_id: folderId,
            sharepoint_setup_folder_id: spResult.setupFolderId,
          })
          .eq('id', body.project_id);
      }

      // Determinar pasta destino via deliverable/task
      let targetFolderId = folderId;
      const { data: actionData } = await supabaseUser
        .from('project_actions')
        .select('stage_id')
        .eq('project_id', body.project_id)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (actionData?.stage_id) {
        const { data: taskData } = await supabaseUser
          .from('project_tasks')
          .select('id, name, deliverable_id, project_deliverables!inner(id, name)')
          .eq('id', actionData.stage_id)
          .maybeSingle();

        if (taskData && (taskData as any).project_deliverables) {
          const deliverable = (taskData as any).project_deliverables;
          const spFolders = await ensureDeliverableTaskFolder(driveId, folderId, deliverable.name, taskData.name);
          targetFolderId = spFolders.taskFolderId || spFolders.deliverableFolderId;
        }
      }

      // Determinar se é PDF (tem file_url no metadata) ou texto
      const metadata = docData.metadata as Record<string, any> | null;
      const fileUrl = metadata?.file_url as string | undefined;

      if (fileUrl) {
        // É um PDF - baixar do Storage e enviar ao SharePoint
        const filePath = metadata?.file_path as string;
        const pdfFileName = filePath 
          ? filePath.split('/').pop() || `${docData.title.replace(/[<>:"/\\|?*]/g, '-')}.pdf`
          : `${docData.title.replace(/[<>:"/\\|?*]/g, '-')}.pdf`;

        const { data: fileData, error: downloadError } = await supabaseUser.storage
          .from('agent-documents')
          .download(filePath || pdfFileName);

        if (!downloadError && fileData) {
          const arrayBuffer = await fileData.arrayBuffer();
          const fileContent = new Uint8Array(arrayBuffer);
          const accessToken = await getSharePointAccessToken();
          await uploadFileToSharePoint(accessToken, driveId, pdfFileName, fileContent, targetFolderId);
          sharepointUploaded = true;
          secureLog('stage-requests-api: PDF enviado ao SharePoint', { documentId: docData.id, pdfFileName });
        } else {
          secureLog('stage-requests-api: Não foi possível baixar PDF do Storage', { error: downloadError?.message });
        }
      } else {
        // Documento de texto - gerar PDF formatado e enviar
        const { PDFDocument: PDFDoc2, StandardFonts: StdFonts2, rgb: pdfRgb2 } = await import('https://esm.sh/pdf-lib@1.17.1');
        const pdfDoc2 = await PDFDoc2.create();
        const helvN = await pdfDoc2.embedFont(StdFonts2.Helvetica);
        const helvB = await pdfDoc2.embedFont(StdFonts2.HelveticaBold);
        const pw2 = 595.28; const ph2 = 841.89; const pm2 = 50; const plh2 = 14; const pmw2 = pw2 - pm2 * 2;
        function wrapT(text: string, font: any, fs: number, mw: number): string[] {
          const words = text.split(' '); const lines: string[] = []; let cur = '';
          for (const w of words) { const t = cur ? `${cur} ${w}` : w; if (font.widthOfTextAtSize(t, fs) > mw && cur) { lines.push(cur); cur = w; } else { cur = t; } }
          if (cur) lines.push(cur); return lines;
        }
        const paras = docData.content.split('\n');
        let pg = pdfDoc2.addPage([pw2, ph2]); let yy = ph2 - pm2;
        pg.drawText(docData.title.replace(/[^\x00-\x7F\xA0-\xFF]/g, ''), { x: pm2, y: yy, size: 16, font: helvB, color: pdfRgb2(0, 0, 0) });
        yy -= 24;
        pg.drawText(`Approved: ${new Date().toLocaleDateString('pt-BR')}`, { x: pm2, y: yy, size: 10, font: helvN }); yy -= 24;
        for (const p of paras) {
          if (!p.trim()) { yy -= plh2; continue; }
          const h1 = p.match(/^#\s+(.+)$/); const h2 = p.match(/^##\s+(.+)$/); const h3 = p.match(/^###\s+(.+)$/);
          const bul = p.match(/^[\s]*[-*+]\s+(.+)$/);
          let cf2 = helvN; let fs2 = 10; let xo2 = pm2; let lt2 = p;
          if (h3) { cf2 = helvB; fs2 = 12; lt2 = h3[1]; yy -= 6; }
          else if (h2) { cf2 = helvB; fs2 = 14; lt2 = h2[1]; yy -= 8; }
          else if (h1) { cf2 = helvB; fs2 = 16; lt2 = h1[1]; yy -= 10; }
          else if (bul) { lt2 = `•  ${bul[1]}`; xo2 = pm2 + 10; }
          lt2 = lt2.replace(/\*\*(.+?)\*\*/g, '$1').replace(/__(.+?)__/g, '$1').replace(/\*(.+?)\*/g, '$1')
            .replace(/_(.+?)_/g, '$1').replace(/`(.+?)`/g, '$1').replace(/\[(.+?)\]\(.+?\)/g, '$1')
            .replace(/[^\x00-\x7F\xA0-\xFF]/g, '');
          if (/^[-*_]{3,}$/.test(lt2.trim())) { yy -= 6; continue; }
          const ls = wrapT(lt2, cf2, fs2, pmw2 - (xo2 - pm2));
          for (const l of ls) {
            if (yy < pm2 + plh2) { pg = pdfDoc2.addPage([pw2, ph2]); yy = ph2 - pm2; }
            pg.drawText(l, { x: xo2, y: yy, size: fs2, font: cf2, color: pdfRgb2(0, 0, 0) });
            yy -= plh2 + (fs2 > 12 ? 4 : 0);
          }
          yy -= 2;
        }
        const pdfB = await pdfDoc2.save();
        const fileName = `${docData.title.replace(/[<>:"/\\|?*]/g, '-')}.pdf`;
        const accessToken = await getSharePointAccessToken();
        await uploadFileToSharePoint(accessToken, driveId, fileName, pdfB, targetFolderId);
        sharepointUploaded = true;
        secureLog('stage-requests-api: Documento PDF enviado ao SharePoint', { documentId: docData.id, fileName });
      }
    }
  } catch (spError) {
    secureLog('stage-requests-api: AVISO - Erro ao enviar doc ao SharePoint (não-crítico)', {
      error: (spError as Error).message,
    });
  }

  return createSuccessResponse({
    message: 'Documento aprovado com sucesso',
    sharepoint_uploaded: sharepointUploaded,
  });
}

// ============= HANDLER PRINCIPAL =============

const handler = createEntityHandler({
  entityName: 'stage-requests-api',
  handlers: {
    listar: listarRequests,
    aprovar: aprovarRequest,
    rejeitar: rejeitarRequest,
    listar_aprovacoes: listarAprovacoes,
    aprovar_documento: aprovarDocumento,
    rejeitar_documento: rejeitarDocumento,
    aprovar_documento_direto: aprovarDocumentoDireto,
  },
});

Deno.serve(handler);
