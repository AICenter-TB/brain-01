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
import {
  ensureProjectFolder,
  ensureDeliverableTaskFolder,
  getSharePointAccessToken,
  uploadFileToSharePoint,
} from '../_shared/sharepointHelper.ts';

function slugifyFilename(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9\-]/g, '');
}

/**
 * Sanitiza texto para ser compatível com fontes WinAnsi (Helvetica, Times, etc.)
 * Remove ou substitui caracteres que não podem ser codificados.
 */
function sanitizeTextForPdf(text: string): string {
  // Mapeamento de caracteres especiais para equivalentes ASCII usando códigos Unicode
  const replacements: [RegExp, string][] = [
    // Letras gregas comuns
    [/\u03A3/g, 'Sigma'], [/\u03C3/g, 'sigma'], [/\u0394/g, 'Delta'], [/\u03B4/g, 'delta'],
    [/\u03A9/g, 'Omega'], [/\u03C9/g, 'omega'], [/\u03B1/g, 'alpha'], [/\u03B2/g, 'beta'],
    [/\u03B3/g, 'gamma'], [/\u03C0/g, 'pi'], [/\u03BC/g, 'mu'], [/\u03BB/g, 'lambda'],
    [/\u03B8/g, 'theta'], [/\u03C6/g, 'phi'], [/\u03C8/g, 'psi'], [/\u03B5/g, 'epsilon'],
    // Símbolos matemáticos
    [/\u2248/g, '~='], [/\u2260/g, '!='], [/\u2264/g, '<='], [/\u2265/g, '>='],
    [/\u221E/g, 'infinity'], [/\u221A/g, 'sqrt'], [/\u2211/g, 'sum'], [/\u220F/g, 'product'],
    [/\u00B1/g, '+/-'], [/\u00F7/g, '/'], [/\u00D7/g, 'x'], [/\u2206/g, 'delta'],
    // Setas
    [/\u2192/g, '->'], [/\u2190/g, '<-'], [/\u2194/g, '<->'], [/\u21D2/g, '=>'], [/\u21D0/g, '<='],
    // Outros símbolos
    [/\u2022/g, '*'], [/\u00B7/g, '.'], [/\u2026/g, '...'], [/\u2013/g, '-'], [/\u2014/g, '--'],
    [/\u2020/g, '+'], [/\u2021/g, '++'], [/\u00B0/g, 'deg'], [/\u2122/g, '(TM)'], [/\u00A9/g, '(C)'], [/\u00AE/g, '(R)'],
    // Aspas e apóstrofos especiais
    [/\u201C/g, '"'], [/\u201D/g, '"'], [/\u2018/g, "'"], [/\u2019/g, "'"], [/\u201E/g, '"'], [/\u201A/g, "'"],
    // Espaços especiais
    [/\u00A0/g, ' '], [/\u2003/g, ' '], [/\u2002/g, ' '],
  ];

  let result = text;
  
  // Aplicar substituições conhecidas
  for (const [pattern, replacement] of replacements) {
    result = result.replace(pattern, replacement);
  }
  
  // Remover quaisquer caracteres restantes fora do range WinAnsi básico
  // Mantém: letras latinas básicas, números, pontuação comum, acentos portugueses
  result = result.replace(/[^\x00-\x7F\xA0-\xFF]/g, '');
  
  return result;
}

async function gerarPdf(context: RequestContext): Promise<Response> {
  const { supabaseUser, userId, body } = context;

  const validation = validateRequiredFields(body, ['project_id', 'agent_id', 'agent_name', 'content', 'message_id']);
  if (!validation.valid) {
    return createErrorResponse(`Campos obrigatórios faltando: ${validation.missing.join(', ')}`, 400);
  }

  const projectId = body.project_id as string;
  const agentId = body.agent_id as string;
  const agentName = sanitizeTextForPdf(truncateString(body.agent_name as string, 120));
  const content = sanitizeTextForPdf(truncateString(body.content as string, 200000));
  const messageId = body.message_id as string;
  const projectName = body.project_name ? sanitizeTextForPdf(truncateString(body.project_name as string, 200)) : undefined;
  const clientName = body.client_name ? sanitizeTextForPdf(truncateString(body.client_name as string, 200)) : undefined;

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

  // Conteúdo - renderiza Markdown com formatação adequada
  for (const para of paragraphs) {
    if (!para.trim()) {
      y -= lineHeight;
      continue;
    }

    // Detectar headers Markdown
    const h1Match = para.match(/^#\s+(.+)$/);
    const h2Match = para.match(/^##\s+(.+)$/);
    const h3Match = para.match(/^###\s+(.+)$/);
    const h4Match = para.match(/^#{4,6}\s+(.+)$/);
    const bulletMatch = para.match(/^[\s]*[-*+]\s+(.+)$/);
    const numberedMatch = para.match(/^[\s]*\d+\.\s+(.+)$/);

    let currentFont = helvetica;
    let fontSize = 10;
    let xOffset = margin;
    let extraSpaceBefore = 0;
    let extraSpaceAfter = 0;
    let lineText = para;

    if (h4Match) {
      currentFont = helveticaBold; fontSize = 11; lineText = h4Match[1];
      extraSpaceBefore = 4; extraSpaceAfter = 2;
    } else if (h3Match) {
      currentFont = helveticaBold; fontSize = 12; lineText = h3Match[1];
      extraSpaceBefore = 6; extraSpaceAfter = 3;
    } else if (h2Match) {
      currentFont = helveticaBold; fontSize = 14; lineText = h2Match[1];
      extraSpaceBefore = 8; extraSpaceAfter = 4;
    } else if (h1Match) {
      currentFont = helveticaBold; fontSize = 16; lineText = h1Match[1];
      extraSpaceBefore = 10; extraSpaceAfter = 5;
    } else if (bulletMatch) {
      lineText = `•  ${bulletMatch[1]}`;
      xOffset = margin + 10;
    } else if (numberedMatch) {
      lineText = numberedMatch[0];
      xOffset = margin + 10;
    }

    // Strip remaining Markdown: bold, italic, inline code, links
    lineText = lineText
      .replace(/\*\*(.+?)\*\*/g, '$1')
      .replace(/__(.+?)__/g, '$1')
      .replace(/\*(.+?)\*/g, '$1')
      .replace(/_(.+?)_/g, '$1')
      .replace(/`(.+?)`/g, '$1')
      .replace(/\[(.+?)\]\(.+?\)/g, '$1')
      .replace(/~~(.+?)~~/g, '$1');

    // Pular linhas de separação (---, ***, ___)
    if (/^[-*_]{3,}$/.test(lineText.trim())) {
      y -= 6;
      continue;
    }

    y -= extraSpaceBefore;

    const lines = wrapText(lineText, currentFont, fontSize, maxWidth - (xOffset - margin));
    for (const line of lines) {
      if (y < margin + lineHeight) {
        page = pdfDoc.addPage([pageWidth, pageHeight]);
        y = pageHeight - margin;
      }
      page.drawText(line, { x: xOffset, y, size: fontSize, font: currentFont, color: rgb(0, 0, 0) });
      y -= lineHeight + (fontSize > 12 ? 4 : 0);
    }
    y -= extraSpaceAfter;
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

  // Upload do PDF para o SharePoint (organizado por deliverable/task)
  let sharepointUploaded = false;
  try {
    const { data: spProjectData } = await supabaseUser
      .from('projects')
      .select('nome, cliente, sharepoint_folder_id, sharepoint_drive_id')
      .eq('id', projectId)
      .single();

    if (spProjectData) {
      let driveId = spProjectData.sharepoint_drive_id;
      let folderId = spProjectData.sharepoint_folder_id;

      if (!driveId || !folderId) {
        const spResult = await ensureProjectFolder(spProjectData.nome, spProjectData.cliente || undefined);
        driveId = spResult.driveId;
        folderId = spResult.projectFolderId;

        await supabaseUser
          .from('projects')
          .update({
            sharepoint_drive_id: driveId,
            sharepoint_folder_id: folderId,
            sharepoint_setup_folder_id: spResult.setupFolderId,
          })
          .eq('id', projectId);
      }

      // Determinar pasta de destino: buscar deliverable/task associados via project_actions
      let targetFolderId = folderId; // fallback: raiz do projeto

      // Tentar encontrar a action associada ao agente para obter stage/deliverable/task
      const { data: actionData } = await supabaseUser
        .from('project_actions')
        .select('stage_id')
        .eq('project_id', projectId)
        .eq('agent_id', agentId)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (actionData?.stage_id) {
        // Buscar task e seu deliverable
        const { data: taskData } = await supabaseUser
          .from('project_tasks')
          .select('id, name, deliverable_id, sharepoint_folder_id, project_deliverables!inner(id, name, sharepoint_folder_id)')
          .eq('id', actionData.stage_id)
          .maybeSingle();

        if (taskData && (taskData as any).project_deliverables) {
          const deliverable = (taskData as any).project_deliverables;
          const spFolders = await ensureDeliverableTaskFolder(
            driveId,
            folderId,
            deliverable.name,
            taskData.name
          );

          targetFolderId = spFolders.taskFolderId || spFolders.deliverableFolderId;

          // Cache folder IDs no banco
          if (spFolders.deliverableFolderId && !deliverable.sharepoint_folder_id) {
            await supabaseUser.from('project_deliverables')
              .update({ sharepoint_folder_id: spFolders.deliverableFolderId })
              .eq('id', deliverable.id);
          }
          if (spFolders.taskFolderId && !taskData.sharepoint_folder_id) {
            await supabaseUser.from('project_tasks')
              .update({ sharepoint_folder_id: spFolders.taskFolderId })
              .eq('id', taskData.id);
          }
        }
      }

      const accessToken = await getSharePointAccessToken();
      await uploadFileToSharePoint(accessToken, driveId, filename, pdfBuffer, targetFolderId);
      sharepointUploaded = true;
      secureLog('generate-agent-pdf: PDF enviado ao SharePoint', { filename, targetFolderId });
    }
  } catch (spError) {
    secureLog('generate-agent-pdf: AVISO - Erro ao enviar PDF ao SharePoint (não-crítico)', {
      error: (spError as Error).message,
    });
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

  // Vetorização do conteúdo gerado para o RAG (tabela `documents`).
  // Faz com que respostas futuras de outros agentes possam usar este conteúdo como contexto.
  let vectorized = false;
  try {
    const openAIApiKey = Deno.env.get('OPENAI_API_KEY');
    if (openAIApiKey) {
      // Limita o conteúdo para o limite da OpenAI (8k tokens ~ 32k chars de margem segura)
      const inputText = content.substring(0, 8000);
      const embeddingResponse = await fetch('https://api.openai.com/v1/embeddings', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${openAIApiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: 'text-embedding-3-small',
          input: inputText,
          encoding_format: 'float',
        }),
      });

      if (embeddingResponse.ok) {
        const embeddingData = await embeddingResponse.json();
        const embedding = embeddingData?.data?.[0]?.embedding;
        if (embedding) {
          await supabaseUser.from('documents').insert({
            project_id: projectId,
            content,
            document_type: 'agent_generated',
            embedding,
            metadata: {
              source: 'generate-agent-pdf',
              agent_id: agentId,
              agent_name: agentName,
              agent_document_id: docRow.id,
              file_url: publicUrl,
            },
          });
          vectorized = true;
          secureLog('generate-agent-pdf: conteúdo vetorizado', { agentDocumentId: docRow.id });
        }
      } else {
        secureLog('generate-agent-pdf: falha ao gerar embedding', { status: embeddingResponse.status });
      }
    }
  } catch (vecErr) {
    secureLog('generate-agent-pdf: AVISO - erro ao vetorizar (não-crítico)', {
      error: (vecErr as Error)?.message,
    });
  }

  return createSuccessResponse({
    document_id: docRow.id,
    file_url: publicUrl,
    filename,
    approval_requested: approvalRequested,
    sharepoint_uploaded: sharepointUploaded,
    vectorized,
  });
}

/**
 * Sincroniza um documento existente com o SharePoint (gera PDF formatado e envia).
 * Usado quando o documento é editado via DocumentEditModal.
 * Se já existir no SharePoint, envia como nova versão.
 */
async function syncToSharePoint(context: RequestContext): Promise<Response> {
  const { supabaseUser, userId, body } = context;

  if (!body.document_id) {
    return createErrorResponse('document_id é obrigatório', 400);
  }

  const documentId = body.document_id as string;

  // Buscar documento
  const { data: docData, error: docError } = await supabaseUser
    .from('agent_documents')
    .select('id, title, content, project_id, agent_id, metadata')
    .eq('id', documentId)
    .single();

  if (docError || !docData) {
    return createErrorResponse('Documento não encontrado', 404);
  }

  // Buscar dados do projeto
  const { data: projectData } = await supabaseUser
    .from('projects')
    .select('nome, sharepoint_folder_id, sharepoint_drive_id')
    .eq('id', docData.project_id)
    .single();

  if (!projectData) {
    return createErrorResponse('Projeto não encontrado', 404);
  }

  // Buscar nome do agente
  const { data: agentData } = await supabaseUser
    .from('agents')
    .select('name')
    .eq('id', docData.agent_id)
    .single();

  const agentName = sanitizeTextForPdf(agentData?.name || 'Agent');
  const contentSanitized = sanitizeTextForPdf(docData.content);

  // Gerar PDF com formatação
  const { PDFDocument, StandardFonts, rgb } = await import('https://esm.sh/pdf-lib@1.17.1');
  const pdfDoc = await PDFDocument.create();
  const helvetica = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const helveticaBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const pageWidth = 595.28;
  const pageHeight = 841.89;
  const margin = 50;
  const lineHeight = 14;
  const maxWidth = pageWidth - margin * 2;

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

  const paragraphs = contentSanitized.split('\n');
  let page = pdfDoc.addPage([pageWidth, pageHeight]);
  let y = pageHeight - margin;

  const title = `${agentName} - ${sanitizeTextForPdf(docData.title)}`;
  page.drawText(title, { x: margin, y, size: 16, font: helveticaBold, color: rgb(0, 0, 0) });
  y -= 24;
  page.drawText(`Updated: ${new Date().toLocaleDateString('pt-BR')}`, { x: margin, y, size: 10, font: helvetica });
  y -= 14;
  page.drawText(`Project: ${sanitizeTextForPdf(projectData.nome)}`, { x: margin, y, size: 10, font: helvetica });
  y -= 24;

  for (const para of paragraphs) {
    if (!para.trim()) { y -= lineHeight; continue; }

    const h1Match = para.match(/^#\s+(.+)$/);
    const h2Match = para.match(/^##\s+(.+)$/);
    const h3Match = para.match(/^###\s+(.+)$/);
    const h4Match = para.match(/^#{4,6}\s+(.+)$/);
    const bulletMatch = para.match(/^[\s]*[-*+]\s+(.+)$/);

    let currentFont = helvetica;
    let fontSize = 10;
    let xOffset = margin;
    let extraSpaceBefore = 0;
    let extraSpaceAfter = 0;
    let lineText = para;

    if (h4Match) { currentFont = helveticaBold; fontSize = 11; lineText = h4Match[1]; extraSpaceBefore = 4; extraSpaceAfter = 2; }
    else if (h3Match) { currentFont = helveticaBold; fontSize = 12; lineText = h3Match[1]; extraSpaceBefore = 6; extraSpaceAfter = 3; }
    else if (h2Match) { currentFont = helveticaBold; fontSize = 14; lineText = h2Match[1]; extraSpaceBefore = 8; extraSpaceAfter = 4; }
    else if (h1Match) { currentFont = helveticaBold; fontSize = 16; lineText = h1Match[1]; extraSpaceBefore = 10; extraSpaceAfter = 5; }
    else if (bulletMatch) { lineText = `•  ${bulletMatch[1]}`; xOffset = margin + 10; }

    lineText = lineText
      .replace(/\*\*(.+?)\*\*/g, '$1').replace(/__(.+?)__/g, '$1')
      .replace(/\*(.+?)\*/g, '$1').replace(/_(.+?)_/g, '$1')
      .replace(/`(.+?)`/g, '$1').replace(/\[(.+?)\]\(.+?\)/g, '$1')
      .replace(/~~(.+?)~~/g, '$1');

    if (/^[-*_]{3,}$/.test(lineText.trim())) { y -= 6; continue; }

    y -= extraSpaceBefore;
    const lines = wrapText(lineText, currentFont, fontSize, maxWidth - (xOffset - margin));
    for (const line of lines) {
      if (y < margin + lineHeight) { page = pdfDoc.addPage([pageWidth, pageHeight]); y = pageHeight - margin; }
      page.drawText(line, { x: xOffset, y, size: fontSize, font: currentFont, color: rgb(0, 0, 0) });
      y -= lineHeight + (fontSize > 12 ? 4 : 0);
    }
    y -= extraSpaceAfter;
  }

  const pdfBuffer = await pdfDoc.save();

  // Upload para SharePoint
  let sharepointUploaded = false;
  try {
    let driveId = projectData.sharepoint_drive_id;
    let folderId = projectData.sharepoint_folder_id;

    if (!driveId || !folderId) {
      const spResult = await ensureProjectFolder(projectData.nome);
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

    // Tentar organizar por deliverable/task se houver action associada
    let targetFolderId = folderId;
    const meta = docData.metadata as Record<string, any> | null;
    const msgId = meta?.message_id;
    if (msgId) {
      // Buscar action do agente para determinar a pasta
      const { data: actionData } = await supabaseUser
        .from('project_actions')
        .select('stage_id')
        .eq('project_id', docData.project_id)
        .eq('agent_id', docData.agent_id)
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
    }

    const safeTitle = slugifyFilename(docData.title) || 'document';
    const filename = `${safeTitle}.pdf`;

    const accessToken = await getSharePointAccessToken();
    await uploadFileToSharePoint(accessToken, driveId, filename, pdfBuffer, targetFolderId);
    sharepointUploaded = true;
    secureLog('sync_to_sharepoint: PDF enviado ao SharePoint', { documentId, filename });
  } catch (spError) {
    secureLog('sync_to_sharepoint: AVISO - Erro ao enviar ao SharePoint', { error: (spError as Error).message });
  }

  return createSuccessResponse({ message: 'Documento sincronizado', sharepoint_uploaded: sharepointUploaded });
}

/**
 * Gera PDF dos slides e envia ao SharePoint
 */
async function syncSlidesSharePoint(context: RequestContext): Promise<Response> {
  const { supabaseUser, body } = context;

  if (!body.project_id || !body.title) {
    return createErrorResponse('project_id e title são obrigatórios', 400);
  }

  const projectId = body.project_id as string;
  const slideTitle = sanitizeTextForPdf(body.title as string);

  // Buscar projeto
  const { data: projectData } = await supabaseUser
    .from('projects')
    .select('nome, sharepoint_folder_id, sharepoint_drive_id')
    .eq('id', projectId)
    .single();

  if (!projectData) {
    return createErrorResponse('Projeto não encontrado', 404);
  }

  // Se o frontend enviou o PDF pronto em base64, usar diretamente
  let pdfBuffer: Uint8Array;
  if (body.pdf_base64) {
    // Decodificar base64 para Uint8Array
    const binaryString = atob(body.pdf_base64 as string);
    const bytes = new Uint8Array(binaryString.length);
    for (let i = 0; i < binaryString.length; i++) {
      bytes[i] = binaryString.charCodeAt(i);
    }
    pdfBuffer = bytes;
    secureLog('sync_slides_sharepoint: usando PDF gerado pelo frontend', { size: pdfBuffer.length });
  } else {
    // Fallback: gerar PDF simples no backend (caso antigo)
    const slides = body.slides as Array<{ title: string; subtitle?: string; bullets?: string[]; notes?: string }>;
    if (!slides) {
      return createErrorResponse('pdf_base64 ou slides são obrigatórios', 400);
    }

    const { PDFDocument, StandardFonts, rgb } = await import('https://esm.sh/pdf-lib@1.17.1');
    const pdfDoc = await PDFDocument.create();
    const helvetica = await pdfDoc.embedFont(StandardFonts.Helvetica);
    const helveticaBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
    const pw = 841.89;
    const ph = 595.28;
    const margin = 50;

    for (let i = 0; i < slides.length; i++) {
      const slide = slides[i];
      const page = pdfDoc.addPage([pw, ph]);
      let y = ph - margin;
      page.drawText(`${i + 1} / ${slides.length}`, { x: pw - margin - 40, y: margin / 2, size: 9, font: helvetica, color: rgb(0.5, 0.5, 0.5) });
      const titleText = sanitizeTextForPdf(slide.title || '');
      page.drawText(titleText, { x: margin, y, size: 28, font: helveticaBold, color: rgb(0, 0, 0) });
      y -= 40;
      if (slide.subtitle) {
        page.drawText(sanitizeTextForPdf(slide.subtitle), { x: margin, y, size: 16, font: helvetica, color: rgb(0.3, 0.3, 0.3) });
        y -= 30;
      }
      if (slide.bullets?.length) {
        y -= 10;
        for (const bullet of slide.bullets) {
          if (y < margin + 20) break;
          const words = sanitizeTextForPdf(`•  ${bullet}`).split(' ');
          let line = '';
          for (const word of words) {
            const test = line ? `${line} ${word}` : word;
            if (helvetica.widthOfTextAtSize(test, 13) > pw - margin * 2 - 20 && line) {
              page.drawText(line, { x: margin + 15, y, size: 13, font: helvetica, color: rgb(0.1, 0.1, 0.1) });
              y -= 20;
              line = word;
            } else {
              line = test;
            }
          }
          if (line) {
            page.drawText(line, { x: margin + 15, y, size: 13, font: helvetica, color: rgb(0.1, 0.1, 0.1) });
            y -= 22;
          }
        }
      }
    }
    pdfBuffer = await pdfDoc.save();
  }

  // Upload ao SharePoint
  let sharepointUploaded = false;
  try {
    let driveId = projectData.sharepoint_drive_id;
    let folderId = projectData.sharepoint_folder_id;

    if (!driveId || !folderId) {
      const spResult = await ensureProjectFolder(projectData.nome);
      driveId = spResult.driveId;
      folderId = spResult.projectFolderId;
      await supabaseUser
        .from('projects')
        .update({ sharepoint_drive_id: driveId, sharepoint_folder_id: folderId })
        .eq('id', projectId);
    }

    const filename = `${slugifyFilename(slideTitle) || 'slides'}-presentation.pdf`;
    const accessToken = await getSharePointAccessToken();
    await uploadFileToSharePoint(accessToken, driveId, filename, pdfBuffer, folderId);
    sharepointUploaded = true;
    secureLog('sync_slides_sharepoint: PDF enviado', { filename });
  } catch (spError) {
    secureLog('sync_slides_sharepoint: erro', { error: (spError as Error).message });
  }

  return createSuccessResponse({ message: 'Slides sincronizados', sharepoint_uploaded: sharepointUploaded });
}

const handler = createEntityHandler({
  entityName: 'generate-agent-pdf',
  handlers: {
    gerar: gerarPdf,
    sync_sharepoint: syncToSharePoint,
    sync_slides_sharepoint: syncSlidesSharePoint,
  },
});

Deno.serve(handler);