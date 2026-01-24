/**
 * MARKETING-API - Edge Function para gerenciamento de Marketing Dashboard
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
 * Lista notificações de marketing do usuário
 */
async function listarNotificacoes(context: RequestContext): Promise<Response> {
  const { supabaseUser, userId, body } = context;
  
  const limit = body.limit || 10;
  
  const { data, error } = await supabaseUser
    .from('marketing_notifications')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) {
    secureLog('marketing-api: Erro ao listar notificações', { error: error.message });
    return createErrorResponse('Erro ao listar notificações', 500);
  }

  return createSuccessResponse({ notifications: data || [] });
}

/**
 * Lista documentos de marketing do usuário
 */
async function listarDocumentos(context: RequestContext): Promise<Response> {
  const { supabaseUser, userId, body } = context;
  
  const limit = body.limit || 50;
  
  const { data, error } = await supabaseUser
    .from('marketing_documents')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) {
    secureLog('marketing-api: Erro ao listar documentos', { error: error.message });
    return createErrorResponse('Erro ao listar documentos', 500);
  }

  return createSuccessResponse({ documents: data || [] });
}

/**
 * Lista planos de marketing do usuário
 */
async function listarPlanos(context: RequestContext): Promise<Response> {
  const { supabaseUser, userId, body } = context;
  
  const limit = body.limit || 100;
  
  const { data, error } = await supabaseUser
    .from('marketing_plans')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) {
    secureLog('marketing-api: Erro ao listar planos', { error: error.message });
    return createErrorResponse('Erro ao listar planos', 500);
  }

  return createSuccessResponse({ plans: data || [] });
}

/**
 * Cria uma nova notificação de marketing
 */
async function criarNotificacao(context: RequestContext): Promise<Response> {
  const { supabaseUser, userId, body } = context;
  
  const validation = validateRequiredFields(body, ['title']);
  if (!validation.valid) {
    return createErrorResponse(`Campos obrigatórios faltando: ${validation.missing.join(', ')}`, 400);
  }

  const notificationData = {
    user_id: userId,
    title: body.title,
    description: body.description || null,
    notification_type: body.notification_type || 'info',
  };

  const { data, error } = await supabaseUser
    .from('marketing_notifications')
    .insert(notificationData)
    .select()
    .single();

  if (error) {
    secureLog('marketing-api: Erro ao criar notificação', { error: error.message });
    return createErrorResponse('Erro ao criar notificação', 500);
  }

  return createSuccessResponse({ notification: data }, 201);
}

/**
 * Marca uma notificação como lida
 */
async function marcarNotificacaoLida(context: RequestContext): Promise<Response> {
  const { supabaseUser, body } = context;
  
  if (!body.id || !isValidUUID(body.id)) {
    return createErrorResponse('ID da notificação inválido', 400);
  }

  const { error } = await supabaseUser
    .from('marketing_notifications')
    .update({ read_at: new Date().toISOString() })
    .eq('id', body.id);

  if (error) {
    secureLog('marketing-api: Erro ao marcar notificação como lida', { error: error.message });
    return createErrorResponse('Erro ao marcar notificação como lida', 500);
  }

  return createSuccessResponse({ message: 'Notificação marcada como lida' });
}

/**
 * Marca todas as notificações como lidas
 */
async function marcarTodasLidas(context: RequestContext): Promise<Response> {
  const { supabaseUser, userId, body } = context;
  
  const unreadIds = body.notification_ids as string[] | undefined;
  
  let query = supabaseUser
    .from('marketing_notifications')
    .update({ read_at: new Date().toISOString() })
    .is('read_at', null);
  
  if (unreadIds && Array.isArray(unreadIds) && unreadIds.length > 0) {
    query = query.in('id', unreadIds);
  }

  const { error } = await query;

  if (error) {
    secureLog('marketing-api: Erro ao marcar notificações como lidas', { error: error.message });
    return createErrorResponse('Erro ao marcar notificações como lidas', 500);
  }

  return createSuccessResponse({ message: 'Notificações marcadas como lidas' });
}

/**
 * Retorna dados do dashboard (stats)
 */
async function obterDashboardStats(context: RequestContext): Promise<Response> {
  const { supabaseUser, userId } = context;
  
  // Buscar planos
  const { data: plans, error: plansError } = await supabaseUser
    .from('marketing_plans')
    .select('id, type');

  if (plansError) {
    secureLog('marketing-api: Erro ao buscar planos', { error: plansError.message });
  }

  // Buscar documentos
  const { data: documents, error: docsError } = await supabaseUser
    .from('marketing_documents')
    .select('id');

  if (docsError) {
    secureLog('marketing-api: Erro ao buscar documentos', { error: docsError.message });
  }

  const plansCreated = plans?.length || 0;
  const contentsGenerated = (plans?.filter((p: any) => p.type === 'content').length || 0) * 10 + (documents?.length || 0);

  const stats = {
    plansCreated,
    contentsGenerated,
    activeUsers: 1,
    hoursOperated: `${Math.max(1, Math.floor(plansCreated / 2))}h`
  };

  return createSuccessResponse({ stats });
}

// ============= HANDLER PRINCIPAL =============

const handler = createEntityHandler({
  entityName: 'marketing-api',
  handlers: {
    listar_notificacoes: listarNotificacoes,
    listar_documentos: listarDocumentos,
    listar_planos: listarPlanos,
    criar_notificacao: criarNotificacao,
    marcar_notificacao_lida: marcarNotificacaoLida,
    marcar_todas_lidas: marcarTodasLidas,
    dashboard_stats: obterDashboardStats,
  },
});

Deno.serve(handler);
