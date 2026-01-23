/**
 * DOCUMENTS-API - Edge Function para gerenciamento de Documentos
 * 
 * Gerencia:
 * - agent_documents: Documentos gerados por agentes
 * - project_uploaded_documents: Documentos enviados pelos usuários
 * 
 * Segue o padrão de Função Única por Entidade.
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

// ============= HANDLERS CRUD =============

/**
 * Lista documentos (agent_documents ou uploaded)
 */
async function listarDocuments(context: RequestContext): Promise<Response> {
  const { supabaseUser, body } = context;
  
  const documentType = body.document_type || 'agent'; // 'agent' ou 'uploaded'
  
  if (documentType === 'agent') {
    let query = supabaseUser
      .from('agent_documents')
      .select(`
        *,
        agent:agents(id, name, icon, color)
      `)
      .order('created_at', { ascending: false });
    
    if (body.project_id) {
      query = query.eq('project_id', body.project_id);
    }
    
    if (body.agent_id) {
      query = query.eq('agent_id', body.agent_id);
    }
    
    if (body.status) {
      query = query.eq('status', body.status);
    }
    
    const { data, error } = await query;
    
    if (error) {
      secureLog('documents-api: Erro ao listar agent_documents', { error: error.message, errorCode: (error as any).code });
      return createErrorResponse('Erro ao listar documentos', 500);
    }
    
    secureLog('documents-api: Listagem de agent_documents', { 
      projectId: body.project_id, 
      count: data?.length ?? 0,
      hasData: !!data
    });
    
    return createSuccessResponse({ documents: data });
    
  } else {
    // Documentos enviados
    let query = supabaseUser
      .from('project_uploaded_documents')
      .select('*')
      .order('created_at', { ascending: false });
    
    if (body.project_id) {
      query = query.eq('project_id', body.project_id);
    }
    
    const { data, error } = await query;
    
    if (error) {
      secureLog('documents-api: Erro ao listar uploaded documents', { error: error.message });
      return createErrorResponse('Erro ao listar documentos', 500);
    }
    
    secureLog('documents-api: Listagem de uploaded documents', { 
      projectId: body.project_id, 
      count: data?.length ?? 0 
    });
    
    return createSuccessResponse({ documents: data });
  }
}

/**
 * Lê um documento específico
 */
async function lerDocument(context: RequestContext): Promise<Response> {
  const { supabaseUser, body } = context;
  
  if (!body.id || !isValidUUID(body.id)) {
    return createErrorResponse('ID do documento inválido', 400);
  }
  
  const documentType = body.document_type || 'agent';
  const table = documentType === 'agent' ? 'agent_documents' : 'project_uploaded_documents';
  
  const { data, error } = await supabaseUser
    .from(table)
    .select('*')
    .eq('id', body.id)
    .single();
  
  if (error) {
    secureLog('documents-api: Erro ao ler documento', { error: error.message });
    return createErrorResponse('Documento não encontrado', 404);
  }
  
  return createSuccessResponse({ document: data });
}

/**
 * Cria um novo documento
 */
async function criarDocument(context: RequestContext): Promise<Response> {
  const { supabaseUser, userId, body } = context;
  
  const documentType = body.document_type || 'agent';
  
  if (documentType === 'agent') {
    const validation = validateRequiredFields(body, ['project_id', 'agent_id', 'title', 'content']);
    if (!validation.valid) {
      return createErrorResponse(`Campos obrigatórios faltando: ${validation.missing.join(', ')}`, 400);
    }
    
    const docData = {
      project_id: body.project_id,
      agent_id: body.agent_id,
      title: body.title,
      content: body.content,
      status: body.status || 'draft',
      metadata: body.metadata || null,
      project_action_id: body.project_action_id || null,
    };
    
    const { data, error } = await supabaseUser
      .from('agent_documents')
      .insert(docData)
      .select()
      .single();
    
    if (error) {
      secureLog('documents-api: Erro ao criar agent_document', { error: error.message });
      return createErrorResponse('Erro ao criar documento', 500);
    }
    
    return createSuccessResponse({ document: data }, 201);
    
  } else {
    const validation = validateRequiredFields(body, ['project_id', 'title', 'file_path', 'file_type', 'file_size']);
    if (!validation.valid) {
      return createErrorResponse(`Campos obrigatórios faltando: ${validation.missing.join(', ')}`, 400);
    }
    
    const docData = {
      project_id: body.project_id,
      user_id: userId,
      title: body.title,
      file_path: body.file_path,
      file_type: body.file_type,
      file_size: body.file_size,
      content: body.content || null,
      metadata: body.metadata || null,
    };
    
    const { data, error } = await supabaseUser
      .from('project_uploaded_documents')
      .insert(docData)
      .select()
      .single();
    
    if (error) {
      secureLog('documents-api: Erro ao criar uploaded document', { error: error.message });
      return createErrorResponse('Erro ao criar documento', 500);
    }
    
    return createSuccessResponse({ document: data }, 201);
  }
}

/**
 * Atualiza um documento existente
 */
async function atualizarDocument(context: RequestContext): Promise<Response> {
  const { supabaseUser, body } = context;
  
  if (!body.id || !isValidUUID(body.id)) {
    return createErrorResponse('ID do documento inválido', 400);
  }
  
  const documentType = body.document_type || 'agent';
  const table = documentType === 'agent' ? 'agent_documents' : 'project_uploaded_documents';
  
  const updateData: Record<string, any> = {
    updated_at: new Date().toISOString(),
  };
  
  // Campos comuns
  if (body.title !== undefined) updateData.title = body.title;
  if (body.content !== undefined) updateData.content = body.content;
  if (body.metadata !== undefined) updateData.metadata = body.metadata;
  
  // Campos específicos para agent_documents
  if (documentType === 'agent') {
    if (body.status !== undefined) updateData.status = body.status;
  }
  
  const { data, error } = await supabaseUser
    .from(table)
    .update(updateData)
    .eq('id', body.id)
    .select()
    .single();
  
  if (error) {
    secureLog('documents-api: Erro ao atualizar documento', { error: error.message });
    return createErrorResponse('Erro ao atualizar documento', 500);
  }
  
  return createSuccessResponse({ document: data });
}

/**
 * Deleta um documento
 */
async function deletarDocument(context: RequestContext): Promise<Response> {
  const { supabaseUser, body } = context;
  
  if (!body.id || !isValidUUID(body.id)) {
    return createErrorResponse('ID do documento inválido', 400);
  }
  
  const documentType = body.document_type || 'agent';
  const table = documentType === 'agent' ? 'agent_documents' : 'project_uploaded_documents';
  
  const { error } = await supabaseUser
    .from(table)
    .delete()
    .eq('id', body.id);
  
  if (error) {
    secureLog('documents-api: Erro ao deletar documento', { error: error.message });
    return createErrorResponse('Erro ao deletar documento', 500);
  }
  
  secureLog('documents-api: Documento deletado', { documentId: body.id });
  return createSuccessResponse({ message: 'Documento deletado com sucesso' });
}

// ============= HANDLER PRINCIPAL =============

const handler = createEntityHandler({
  entityName: 'documents-api',
  handlers: {
    listar: listarDocuments,
    ler: lerDocument,
    criar: criarDocument,
    atualizar: atualizarDocument,
    deletar: deletarDocument,
  },
});

Deno.serve(handler);
