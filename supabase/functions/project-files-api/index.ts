/**
 * PROJECT-FILES-API - Edge Function para gerenciamento centralizado de arquivos
 * 
 * Gerencia a tabela project_files com CRUD completo.
 * Suporta upload via base64 para o bucket agent-documents.
 * Segue o padrão de Função Única por Entidade.
 */

import {
  createEntityHandler,
  validateRequiredFields,
  isValidUUID,
  type RequestContext,
} from '../_shared/baseHandler.ts';
import {
  createErrorResponse,
  createSuccessResponse,
  secureLog,
  truncateString,
} from '../_shared/security.ts';

// ============= LISTAR =============

async function listarFiles(context: RequestContext): Promise<Response> {
  const { supabaseUser, body } = context;

  let query = supabaseUser
    .from('project_files')
    .select('*')
    .order('created_at', { ascending: false });

  if (body.project_id) {
    query = query.eq('project_id', body.project_id);
  }
  if (body.deliverable_id) {
    query = query.eq('deliverable_id', body.deliverable_id);
  }
  if (body.task_id) {
    query = query.eq('task_id', body.task_id);
  }

  const { data, error } = await query;

  if (error) {
    secureLog('project-files-api: Erro ao listar', { error: error.message });
    return createErrorResponse('Erro ao listar arquivos', 500);
  }

  return createSuccessResponse({ files: data });
}

// ============= LER =============

async function lerFile(context: RequestContext): Promise<Response> {
  const { supabaseUser, body } = context;

  if (!body.id || !isValidUUID(body.id)) {
    return createErrorResponse('ID do arquivo inválido', 400);
  }

  const { data, error } = await supabaseUser
    .from('project_files')
    .select('*')
    .eq('id', body.id)
    .single();

  if (error) {
    secureLog('project-files-api: Erro ao ler', { error: error.message });
    return createErrorResponse('Arquivo não encontrado', 404);
  }

  return createSuccessResponse({ file: data });
}

// ============= CRIAR (com upload) =============

async function criarFile(context: RequestContext): Promise<Response> {
  const { supabaseUser, userId, body } = context;

  const validation = validateRequiredFields(body, ['project_id', 'file_name', 'file_data', 'file_type']);
  if (!validation.valid) {
    return createErrorResponse(`Campos obrigatórios faltando: ${validation.missing.join(', ')}`, 400);
  }

  const projectId = body.project_id as string;
  const fileName = truncateString(body.file_name as string, 255);
  const fileData = body.file_data as string; // base64
  const fileType = body.file_type as string;
  const fileSize = (body.file_size as number) || 0;
  const description = body.description as string || null;
  const deliverableId = body.deliverable_id || null;
  const taskId = body.task_id || null;

  secureLog('project-files-api: iniciando upload', { userId, projectId, fileName });

  try {
    // Decodificar base64
    const binaryData = Uint8Array.from(atob(fileData), c => c.charCodeAt(0));

    // Gerar nome único
    const fileExt = fileName.split('.').pop() || 'bin';
    const uniqueFileName = `${Date.now()}-${Math.random().toString(36).substring(7)}.${fileExt}`;
    const filePath = `${projectId}/files/${uniqueFileName}`;

    // Upload para Storage
    const { error: uploadError } = await supabaseUser.storage
      .from('agent-documents')
      .upload(filePath, binaryData, { contentType: fileType, upsert: false });

    if (uploadError) {
      secureLog('project-files-api: erro no upload', { error: uploadError.message });
      return createErrorResponse(`Erro no upload: ${uploadError.message}`, 400);
    }

    // Obter URL pública
    const { data: publicUrlData } = supabaseUser.storage
      .from('agent-documents')
      .getPublicUrl(filePath);

    // Inserir registro
    const { data: fileRow, error: insertError } = await supabaseUser
      .from('project_files')
      .insert({
        project_id: projectId,
        deliverable_id: deliverableId,
        task_id: taskId,
        file_name: fileName,
        file_url: publicUrlData.publicUrl,
        file_path: filePath,
        file_type: fileType,
        file_size: fileSize,
        description,
        uploaded_by: userId,
      })
      .select()
      .single();

    if (insertError) {
      secureLog('project-files-api: erro ao inserir', { error: insertError.message });
      // Limpar arquivo do storage
      await supabaseUser.storage.from('agent-documents').remove([filePath]);
      return createErrorResponse(`Erro ao salvar arquivo: ${insertError.message}`, 400);
    }

    return createSuccessResponse({ file: fileRow }, 201);
  } catch (error) {
    secureLog('project-files-api: erro inesperado', { error: (error as Error).message });
    return createErrorResponse(`Erro inesperado: ${(error as Error).message}`, 500);
  }
}

// ============= ATUALIZAR =============

async function atualizarFile(context: RequestContext): Promise<Response> {
  const { supabaseUser, body } = context;

  if (!body.id || !isValidUUID(body.id)) {
    return createErrorResponse('ID do arquivo inválido', 400);
  }

  const updateData: Record<string, any> = {};
  if (body.description !== undefined) updateData.description = body.description;
  if (body.deliverable_id !== undefined) updateData.deliverable_id = body.deliverable_id;
  if (body.task_id !== undefined) updateData.task_id = body.task_id;

  const { data, error } = await supabaseUser
    .from('project_files')
    .update(updateData)
    .eq('id', body.id)
    .select()
    .single();

  if (error) {
    secureLog('project-files-api: erro ao atualizar', { error: error.message });
    return createErrorResponse('Erro ao atualizar arquivo', 500);
  }

  return createSuccessResponse({ file: data });
}

// ============= DELETAR =============

async function deletarFile(context: RequestContext): Promise<Response> {
  const { supabaseUser, body } = context;

  if (!body.id || !isValidUUID(body.id)) {
    return createErrorResponse('ID do arquivo inválido', 400);
  }

  // Buscar file_path antes de deletar
  const { data: fileData, error: fetchError } = await supabaseUser
    .from('project_files')
    .select('file_path')
    .eq('id', body.id)
    .single();

  if (fetchError) {
    return createErrorResponse('Arquivo não encontrado', 404);
  }

  // Deletar do Storage
  if (fileData?.file_path) {
    await supabaseUser.storage.from('agent-documents').remove([fileData.file_path]);
  }

  // Deletar registro
  const { error } = await supabaseUser
    .from('project_files')
    .delete()
    .eq('id', body.id);

  if (error) {
    secureLog('project-files-api: erro ao deletar', { error: error.message });
    return createErrorResponse('Erro ao deletar arquivo', 500);
  }

  return createSuccessResponse({ message: 'Arquivo deletado com sucesso' });
}

// ============= HANDLER PRINCIPAL =============

const handler = createEntityHandler({
  entityName: 'project-files-api',
  handlers: {
    listar: listarFiles,
    ler: lerFile,
    criar: criarFile,
    atualizar: atualizarFile,
    deletar: deletarFile,
  },
});

Deno.serve(handler);
