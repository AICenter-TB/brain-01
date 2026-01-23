/**
 * UPLOAD-DOCUMENT - Edge Function para upload de documentos de projeto
 * 
 * Esta função recebe o arquivo via base64 e faz o upload para o Storage,
 * garantindo que o RLS seja respeitado através do supabaseUser (JWT real).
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

async function uploadDocument(context: RequestContext): Promise<Response> {
  const { supabaseUser, userId, body } = context;

  const validation = validateRequiredFields(body, ['project_id', 'file_name', 'file_data', 'file_type']);
  if (!validation.valid) {
    return createErrorResponse(`Campos obrigatórios faltando: ${validation.missing.join(', ')}`, 400);
  }

  const projectId = body.project_id as string;
  const fileName = truncateString(body.file_name as string, 255);
  const fileData = body.file_data as string; // base64
  const fileType = body.file_type as string;
  const fileSize = body.file_size as number || 0;

  secureLog('upload-document: iniciando upload', { userId, projectId, fileName });

  try {
    // Decodificar base64 para Uint8Array
    const binaryData = Uint8Array.from(atob(fileData), c => c.charCodeAt(0));
    
    // Gerar nome único do arquivo
    const fileExt = fileName.split('.').pop() || 'txt';
    const uniqueFileName = `${Date.now()}-${Math.random().toString(36).substring(7)}.${fileExt}`;
    const filePath = `${projectId}/${uniqueFileName}`;

    // Upload para o Storage usando supabaseUser (com JWT real)
    const { error: uploadError } = await supabaseUser.storage
      .from('agent-documents')
      .upload(filePath, binaryData, { 
        contentType: fileType,
        upsert: false 
      });

    if (uploadError) {
      secureLog('upload-document: erro no upload storage', { error: uploadError.message });
      return createErrorResponse(`Erro no upload: ${uploadError.message}`, 400);
    }

    // Criar registro na tabela project_uploaded_documents
    const { data: docRow, error: docError } = await supabaseUser
      .from('project_uploaded_documents')
      .insert({
        project_id: projectId,
        user_id: userId,
        title: fileName,
        file_path: filePath,
        file_type: fileType,
        file_size: fileSize,
        content: '',
        metadata: {
          original_name: fileName,
          uploaded_at: new Date().toISOString(),
        }
      })
      .select()
      .single();

    if (docError) {
      secureLog('upload-document: erro ao inserir documento', { error: docError.message });
      // Tentar limpar o arquivo do storage em caso de erro
      await supabaseUser.storage.from('agent-documents').remove([filePath]);
      return createErrorResponse(`Erro ao salvar documento: ${docError.message}`, 400);
    }

    secureLog('upload-document: documento criado', { documentId: docRow.id });

    // Obter URL pública
    const { data: publicUrlData } = supabaseUser.storage
      .from('agent-documents')
      .getPublicUrl(filePath);

    return createSuccessResponse({
      document_id: docRow.id,
      file_path: filePath,
      file_url: publicUrlData.publicUrl,
    });
  } catch (error) {
    secureLog('upload-document: erro inesperado', { error: (error as Error).message });
    return createErrorResponse(`Erro inesperado: ${(error as Error).message}`, 500);
  }
}

const handler = createEntityHandler({
  entityName: 'upload-document',
  handlers: {
    upload: uploadDocument,
  },
});

Deno.serve(handler);
