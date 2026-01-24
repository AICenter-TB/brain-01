/**
 * NOTIFICATIONS-API - Edge Function para gerenciamento de Notificações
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

// ============= HANDLERS =============

/**
 * Lista notificações de mensagens do usuário
 */
async function listarNotificacoesMensagens(context: RequestContext): Promise<Response> {
  const { supabaseUser, userId, body } = context;
  
  const limit = body.limit || 20;
  
  const { data: messageNotifications, error } = await supabaseUser
    .from('message_notifications')
    .select(`
      *,
      messages (
        content,
        user_id
      ),
      message_blocks (
        name,
        color
      )
    `)
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) {
    secureLog('notifications-api: Erro ao listar notificações de mensagens', { error: error.message });
    return createErrorResponse('Erro ao listar notificações', 500);
  }

  // Get profiles for message senders
  const messageUserIds = [...new Set(messageNotifications?.map((n: any) => n.messages?.user_id).filter(Boolean) || [])];
  let profilesData: any[] = [];
  
  if (messageUserIds.length > 0) {
    const { data } = await supabaseUser
      .from('profiles')
      .select('id, display_name, email')
      .in('id', messageUserIds);
    profilesData = data || [];
  }

  // Map notifications with profiles
  const mappedNotifications = messageNotifications?.map((n: any) => ({
    ...n,
    type: 'message',
    messages: {
      ...n.messages,
      profiles: profilesData.find(p => p.id === n.messages?.user_id)
    }
  })) || [];

  return createSuccessResponse({ notifications: mappedNotifications });
}

/**
 * Lista notificações de documentos do usuário
 */
async function listarNotificacoesDocumentos(context: RequestContext): Promise<Response> {
  const { supabaseUser, userId, body } = context;
  
  const limit = body.limit || 20;
  
  const { data: documentNotifications, error } = await supabaseUser
    .from('document_notifications')
    .select(`
      *,
      agent_documents (
        title,
        content,
        agents (
          name,
          color
        )
      ),
      projects (
        nome
      )
    `)
    .eq('recipient_id', userId)
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) {
    secureLog('notifications-api: Erro ao listar notificações de documentos', { error: error.message });
    return createErrorResponse('Erro ao listar notificações', 500);
  }

  // Get sender profiles
  const senderIds = [...new Set(documentNotifications?.map((n: any) => n.sender_id).filter(Boolean) || [])];
  let profilesData: any[] = [];
  
  if (senderIds.length > 0) {
    const { data } = await supabaseUser
      .from('profiles')
      .select('id, display_name, email')
      .in('id', senderIds);
    profilesData = data || [];
  }

  // Map notifications with sender profiles
  const mappedNotifications = documentNotifications?.map((n: any) => ({
    ...n,
    type: 'document',
    sender_profile: profilesData.find(p => p.id === n.sender_id)
  })) || [];

  return createSuccessResponse({ notifications: mappedNotifications });
}

/**
 * Lista todas as notificações combinadas (mensagens + documentos)
 */
async function listarTodas(context: RequestContext): Promise<Response> {
  const { supabaseUser, userId, body } = context;
  
  const limit = body.limit || 20;
  
  // Fetch message notifications
  const { data: messageNotifications, error: msgError } = await supabaseUser
    .from('message_notifications')
    .select(`
      *,
      messages (
        content,
        user_id
      ),
      message_blocks (
        name,
        color
      )
    `)
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(limit);

  if (msgError) {
    secureLog('notifications-api: Erro ao listar notificações de mensagens', { error: msgError.message });
    return createErrorResponse('Erro ao listar notificações', 500);
  }

  // Fetch document notifications
  const { data: documentNotifications, error: docError } = await supabaseUser
    .from('document_notifications')
    .select(`
      *,
      agent_documents (
        title,
        content,
        agents (
          name,
          color
        )
      ),
      projects (
        nome
      )
    `)
    .eq('recipient_id', userId)
    .order('created_at', { ascending: false })
    .limit(limit);

  if (docError) {
    secureLog('notifications-api: Erro ao listar notificações de documentos', { error: docError.message });
    return createErrorResponse('Erro ao listar notificações', 500);
  }

  // Get all unique user IDs for profiles
  const messageUserIds = [...new Set(messageNotifications?.map((n: any) => n.messages?.user_id).filter(Boolean) || [])];
  const documentSenderIds = [...new Set(documentNotifications?.map((n: any) => n.sender_id).filter(Boolean) || [])];
  const allUserIds = [...new Set([...messageUserIds, ...documentSenderIds])];
  
  let profilesData: any[] = [];
  if (allUserIds.length > 0) {
    const { data } = await supabaseUser
      .from('profiles')
      .select('id, display_name, email')
      .in('id', allUserIds);
    profilesData = data || [];
  }

  // Map message notifications
  const mappedMessageNotifications = messageNotifications?.map((n: any) => ({
    ...n,
    type: 'message',
    messages: {
      ...n.messages,
      profiles: profilesData.find(p => p.id === n.messages?.user_id)
    }
  })) || [];

  // Map document notifications
  const mappedDocumentNotifications = documentNotifications?.map((n: any) => ({
    ...n,
    type: 'document',
    sender_profile: profilesData.find(p => p.id === n.sender_id)
  })) || [];

  // Combine and sort all notifications
  const allNotifications = [...mappedMessageNotifications, ...mappedDocumentNotifications]
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
    .slice(0, limit);

  const unreadCount = allNotifications.filter(n => !n.read_at).length;

  return createSuccessResponse({ 
    notifications: allNotifications,
    unreadCount
  });
}

/**
 * Marca notificação como lida
 */
async function marcarLida(context: RequestContext): Promise<Response> {
  const { supabaseUser, body } = context;
  
  const validation = validateRequiredFields(body, ['id', 'type']);
  if (!validation.valid) {
    return createErrorResponse(`Campos obrigatórios faltando: ${validation.missing.join(', ')}`, 400);
  }

  if (!isValidUUID(body.id)) {
    return createErrorResponse('ID inválido', 400);
  }

  const table = body.type === 'message' ? 'message_notifications' : 'document_notifications';
  
  const { error } = await supabaseUser
    .from(table)
    .update({ read_at: new Date().toISOString() })
    .eq('id', body.id);

  if (error) {
    secureLog('notifications-api: Erro ao marcar como lida', { error: error.message });
    return createErrorResponse('Erro ao marcar notificação como lida', 500);
  }

  return createSuccessResponse({ message: 'Notificação marcada como lida' });
}

/**
 * Marca todas as notificações como lidas
 */
async function marcarTodasLidas(context: RequestContext): Promise<Response> {
  const { supabaseUser, userId } = context;
  
  const now = new Date().toISOString();
  
  // Mark all message notifications as read
  const { error: msgError } = await supabaseUser
    .from('message_notifications')
    .update({ read_at: now })
    .eq('user_id', userId)
    .is('read_at', null);

  if (msgError) {
    secureLog('notifications-api: Erro ao marcar mensagens como lidas', { error: msgError.message });
  }

  // Mark all document notifications as read
  const { error: docError } = await supabaseUser
    .from('document_notifications')
    .update({ read_at: now })
    .eq('recipient_id', userId)
    .is('read_at', null);

  if (docError) {
    secureLog('notifications-api: Erro ao marcar documentos como lidos', { error: docError.message });
  }

  if (msgError && docError) {
    return createErrorResponse('Erro ao marcar notificações como lidas', 500);
  }

  return createSuccessResponse({ message: 'Todas as notificações marcadas como lidas' });
}

// ============= HANDLER PRINCIPAL =============

const handler = createEntityHandler({
  entityName: 'notifications-api',
  handlers: {
    listar_mensagens: listarNotificacoesMensagens,
    listar_documentos: listarNotificacoesDocumentos,
    listar: listarTodas,
    marcar_lida: marcarLida,
    marcar_todas_lidas: marcarTodasLidas,
  },
});

Deno.serve(handler);
