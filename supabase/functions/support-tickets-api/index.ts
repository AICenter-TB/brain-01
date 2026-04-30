/**
 * SUPPORT-TICKETS-API - Edge Function para gestão de chamados de suporte
 *
 * Padrão: 1 função única por entidade. Ações via campo 'action' do body.
 * - criar:  cria um novo ticket vinculado ao usuário autenticado
 * - listar: lista tickets do usuário (admin vê todos)
 * - atualizar_status: somente admin
 *
 * Segurança:
 * - Tokens opacos + CSRF via createEntityHandler
 * - RLS aplicado no banco através do supabaseUser (com JWT real)
 */

import {
  createErrorResponse,
  createSuccessResponse,
  secureLog,
} from '../_shared/security.ts';
import {
  createEntityHandler,
  validateRequiredFields,
  type RequestContext,
} from '../_shared/baseHandler.ts';

const VALID_TYPES = ['critical', 'bug', 'question', 'ai_agent_request', 'other'];
const VALID_PRIORITIES = ['low', 'medium', 'high'];
const VALID_STATUSES = ['open', 'review', 'closed'];

// ============= HANDLERS =============

async function criarTicket(context: RequestContext): Promise<Response> {
  const { supabaseUser, userId, body } = context;

  const validation = validateRequiredFields(body, [
    'userName',
    'userEmail',
    'type',
    'title',
    'description',
    'pageModule',
    'priority',
  ]);
  if (!validation.valid) {
    return createErrorResponse(
      `Required fields missing: ${validation.missing.join(', ')}`,
      400,
    );
  }

  if (!VALID_TYPES.includes(body.type)) {
    return createErrorResponse('Invalid ticket type', 400);
  }
  if (!VALID_PRIORITIES.includes(body.priority)) {
    return createErrorResponse('Invalid priority', 400);
  }

  // Length / sanity limits
  if (typeof body.title !== 'string' || body.title.trim().length === 0 || body.title.length > 200) {
    return createErrorResponse('Title must be 1-200 characters', 400);
  }
  if (typeof body.description !== 'string' || body.description.trim().length === 0 || body.description.length > 5000) {
    return createErrorResponse('Description must be 1-5000 characters', 400);
  }

  const attachments = Array.isArray(body.attachments) ? body.attachments : [];

  const insertPayload = {
    user_id: userId,
    user_name: String(body.userName).slice(0, 200),
    user_email: String(body.userEmail).slice(0, 255),
    type: body.type,
    project_id: body.projectId || null,
    title: body.title.trim(),
    description: body.description.trim(),
    page_module: String(body.pageModule).slice(0, 100),
    priority: body.priority,
    status: 'open',
    attachments,
  };

  const { data, error } = await supabaseUser
    .from('support_tickets')
    .insert(insertPayload)
    .select('*')
    .single();

  if (error) {
    secureLog('support-tickets-api: failed to create ticket', { error: error.message });
    return createErrorResponse('Failed to create ticket', 500);
  }

  return createSuccessResponse({ ticket: data });
}

async function listarTickets(context: RequestContext): Promise<Response> {
  const { supabaseUser, userId, body } = context;

  const limit = Math.min(Number(body.limit) || 100, 500);
  const search = typeof body.search === 'string' ? body.search.trim() : '';

  let query = supabaseUser
    .from('support_tickets')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(limit);

  // RLS already restricts to own + admin sees all; this is just an extra hint for indexes
  if (body.onlyMine) {
    query = query.eq('user_id', userId);
  }

  if (search) {
    // ILIKE pattern; sanitize % and _
    const safe = search.replace(/[%_]/g, (c) => `\\${c}`);
    query = query.or(
      `title.ilike.%${safe}%,description.ilike.%${safe}%,ticket_code.ilike.%${safe}%`,
    );
  }

  const { data, error } = await query;

  if (error) {
    secureLog('support-tickets-api: failed to list tickets', { error: error.message });
    return createErrorResponse('Failed to list tickets', 500);
  }

  // Resolve project names for display (Project column)
  const projectIds = [...new Set((data || []).map((t: any) => t.project_id).filter(Boolean))];
  let projectsMap: Record<string, string> = {};
  if (projectIds.length > 0) {
    const { data: projects } = await supabaseUser
      .from('projects')
      .select('id, nome')
      .in('id', projectIds);
    projectsMap = (projects || []).reduce((acc: Record<string, string>, p: any) => {
      acc[p.id] = p.nome;
      return acc;
    }, {});
  }

  // Resolve responsible profiles (name + avatar)
  const responsibleIds = [...new Set((data || []).map((t: any) => t.responsible_id).filter(Boolean))];
  let responsibleMap: Record<string, { name: string; avatar: string | null; email: string | null }> = {};
  if (responsibleIds.length > 0) {
    const { data: profiles } = await supabaseUser
      .from('profiles')
      .select('id, display_name, email, foto_perfil')
      .in('id', responsibleIds);
    responsibleMap = (profiles || []).reduce((acc: Record<string, any>, p: any) => {
      acc[p.id] = {
        name: p.display_name || p.email || '—',
        avatar: p.foto_perfil || null,
        email: p.email || null,
      };
      return acc;
    }, {});
  }

  const enriched = (data || []).map((t: any) => ({
    ...t,
    project_name: t.project_id ? projectsMap[t.project_id] || null : null,
    responsible_name: t.responsible_id ? responsibleMap[t.responsible_id]?.name || null : null,
    responsible_avatar: t.responsible_id ? responsibleMap[t.responsible_id]?.avatar || null : null,
    responsible_email: t.responsible_id ? responsibleMap[t.responsible_id]?.email || null : null,
  }));

  return createSuccessResponse({ tickets: enriched });
}

async function atualizarStatus(context: RequestContext): Promise<Response> {
  const { supabaseUser, body } = context;

  const validation = validateRequiredFields(body, ['id', 'status']);
  if (!validation.valid) {
    return createErrorResponse(
      `Required fields missing: ${validation.missing.join(', ')}`,
      400,
    );
  }

  if (!VALID_STATUSES.includes(body.status)) {
    return createErrorResponse('Invalid status', 400);
  }

  const updatePayload: Record<string, any> = { status: body.status };
  if (body.responsibleId) {
    updatePayload.responsible_id = body.responsibleId;
  }

  // RLS will block if not owner or admin
  const { data, error } = await supabaseUser
    .from('support_tickets')
    .update(updatePayload)
    .eq('id', body.id)
    .select('*')
    .single();

  if (error) {
    secureLog('support-tickets-api: failed to update ticket', { error: error.message });
    return createErrorResponse('Failed to update ticket', 500);
  }

  return createSuccessResponse({ ticket: data });
}

async function listarResponsaveis(context: RequestContext): Promise<Response> {
  const { supabaseUser, userId } = context;

  // Only admins can list assignable responsibles
  const { data: roleRow } = await supabaseUser
    .from('user_roles')
    .select('role')
    .eq('user_id', userId)
    .eq('role', 'admin')
    .maybeSingle();

  if (!roleRow) {
    return createErrorResponse('Forbidden — admin only', 403);
  }

  // List all admins as the IA Center support team
  const { data: admins, error } = await supabaseUser
    .from('user_roles')
    .select('user_id, profiles:profiles!inner(id, display_name, email, foto_perfil)')
    .eq('role', 'admin');

  if (error) {
    secureLog('support-tickets-api: failed to list admins', { error: error.message });
    return createErrorResponse('Failed to list admins', 500);
  }

  const responsibles = (admins || []).map((row: any) => ({
    id: row.profiles.id,
    name: row.profiles.display_name || row.profiles.email || '—',
    email: row.profiles.email || null,
    avatar: row.profiles.foto_perfil || null,
  }));

  return createSuccessResponse({ responsibles });
}

async function atribuirResponsavel(context: RequestContext): Promise<Response> {
  const { supabaseUser, userId, body } = context;

  const validation = validateRequiredFields(body, ['id']);
  if (!validation.valid) {
    return createErrorResponse(
      `Required fields missing: ${validation.missing.join(', ')}`,
      400,
    );
  }

  // Admin guard
  const { data: roleRow } = await supabaseUser
    .from('user_roles')
    .select('role')
    .eq('user_id', userId)
    .eq('role', 'admin')
    .maybeSingle();

  if (!roleRow) {
    return createErrorResponse('Forbidden — admin only', 403);
  }

  // null/undefined => unassign
  const responsibleId = body.responsibleId ?? null;

  const { data, error } = await supabaseUser
    .from('support_tickets')
    .update({ responsible_id: responsibleId })
    .eq('id', body.id)
    .select('*')
    .single();

  if (error) {
    secureLog('support-tickets-api: failed to assign responsible', { error: error.message });
    return createErrorResponse('Failed to assign responsible', 500);
  }

  return createSuccessResponse({ ticket: data });
}

// ============= HANDLER PRINCIPAL =============

const handler = createEntityHandler({
  entityName: 'support-tickets-api',
  handlers: {
    criar: criarTicket,
    listar: listarTickets,
    atualizar_status: atualizarStatus,
    listar_responsaveis: listarResponsaveis,
    atribuir_responsavel: atribuirResponsavel,
  },
});

Deno.serve(handler);
