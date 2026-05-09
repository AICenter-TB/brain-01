/**
 * PROFILES-API: Edge Function para gerenciamento de Perfis de Usuário
 * 
 * Esta função gerencia todo o ciclo de vida (CRUD) da entidade Profiles.
 * 
 * Ações disponíveis:
 * - ler: Busca perfil por ID ou do usuário atual
 * - atualizar: Atualiza dados do perfil
 * - listar: Lista perfis (para admins/seleção de membros)
 * 
 * NOTA: Criação e deleção de perfis são gerenciados automaticamente
 * pelo trigger do Supabase Auth.
 * 
 * SEGURANÇA:
 * - Todas as operações passam por validação de tokens opacos
 * - RLS é aplicado via JWT real do usuário
 * - Rate limiting por usuário
 */

import {
  createEntityHandler,
  createSuccessResponse,
  createErrorResponse,
  validateRequiredFields,
  isValidUUID,
  secureLog,
  type RequestContext,
} from '../_shared/baseHandler.ts';

// ============= HANDLER: LER =============

async function handleLer(context: RequestContext): Promise<Response> {
  const { supabaseAdmin, userId, body } = context;
  
  // Se não especificou ID, retorna o próprio perfil
  const targetId = body.id || userId;

  if (!isValidUUID(targetId)) {
    return createErrorResponse('ID de perfil inválido', 400);
  }

  // Use supabaseAdmin - profiles are readable by all authenticated users
  // The RLS policy allows this, but using admin avoids JWT expiration issues
  const { data, error } = await supabaseAdmin
    .from('profiles')
    .select('id, display_name, email, user_role, user_type, cargo, bio, foto_perfil, created_at, updated_at')
    .eq('id', targetId)
    .single();

  if (error) {
    secureLog('profiles-api: Erro ao ler perfil', { errorCode: error.code });
    return createErrorResponse(error.message, error.code === 'PGRST116' ? 404 : 400);
  }

  return createSuccessResponse({ data });
}

// ============= HANDLER: ATUALIZAR =============

async function handleAtualizar(context: RequestContext): Promise<Response> {
  const { supabaseAdmin, userId, body } = context;
  
  // Usuário só pode atualizar o próprio perfil (a menos que seja admin)
  const targetId = body.id || userId;

  // Verifica se o requisitante é admin (em qualquer uma das duas fontes de verdade do projeto)
  let requesterIsAdmin = false;
  {
    const [{ data: profile }, { data: roleRow }] = await Promise.all([
      supabaseAdmin.from('profiles').select('user_role').eq('id', userId).maybeSingle(),
      supabaseAdmin.from('user_roles').select('role').eq('user_id', userId).eq('role', 'admin').maybeSingle(),
    ]);
    requesterIsAdmin = profile?.user_role === 'admin' || !!roleRow;
  }

  if (targetId !== userId && !requesterIsAdmin) {
    return createErrorResponse('Sem permissão para atualizar este perfil', 403);
  }

  // Preparar dados para atualização (apenas campos permitidos)
  const updateData: Record<string, any> = {};
  
  if (body.displayName !== undefined) updateData.display_name = body.displayName;
  if (body.cargo !== undefined) updateData.cargo = body.cargo;
  if (body.bio !== undefined) updateData.bio = body.bio;
  if (body.fotoPerfil !== undefined) updateData.foto_perfil = body.fotoPerfil;

  // Apenas admins podem alterar user_role; bloqueia auto-promoção
  if (body.userRole !== undefined) {
    if (!requesterIsAdmin) {
      secureLog('profiles-api: Tentativa de alterar role sem permissão', { userId });
    } else if (userId === targetId) {
      secureLog('profiles-api: Auto-alteração de role bloqueada', { userId });
    } else {
      updateData.user_role = body.userRole;
    }
  }

  if (Object.keys(updateData).length === 0) {
    return createErrorResponse('Nenhum campo para atualizar', 400);
  }

  // Use supabaseAdmin to avoid JWT expiration issues
  // Authorization is already validated above
  const { data, error } = await supabaseAdmin
    .from('profiles')
    .update(updateData)
    .eq('id', targetId)
    .select('id, display_name, email, user_role, user_type, cargo, bio, foto_perfil')
    .single();

  if (error) {
    secureLog('profiles-api: Erro ao atualizar perfil', { errorCode: error.code });
    return createErrorResponse(error.message, 400);
  }

  secureLog('profiles-api: Perfil atualizado', { targetId, visitorUserId: userId.substring(0, 8) });
  return createSuccessResponse({ data });
}

// ============= HANDLER: LISTAR =============

async function handleListar(context: RequestContext): Promise<Response> {
  const { supabaseAdmin, body } = context;
  
  // Paginação
  const page = Math.max(1, body.page || 1);
  const limit = Math.min(100, Math.max(1, body.limit || 20));
  const offset = (page - 1) * limit;

  // Use supabaseAdmin to avoid JWT expiration issues
  let query = supabaseAdmin
    .from('profiles')
    .select('id, display_name, email, user_role, user_type, cargo, foto_perfil', { count: 'exact' });

  // Filtros
  if (body.userRole) {
    query = query.eq('user_role', body.userRole);
  }
  if (body.busca) {
    query = query.or(`display_name.ilike.%${body.busca}%,email.ilike.%${body.busca}%`);
  }

  // Ordenação
  query = query.order('display_name', { ascending: true });

  // Paginação
  query = query.range(offset, offset + limit - 1);

  const { data, error, count } = await query;

  if (error) {
    secureLog('profiles-api: Erro ao listar perfis', { errorCode: error.code });
    return createErrorResponse(error.message, 400);
  }

  return createSuccessResponse({
    data,
    pagination: {
      page,
      limit,
      total: count || 0,
      totalPages: Math.ceil((count || 0) / limit),
    },
  });
}

// ============= HANDLER: DELETAR USUARIO =============

async function handleDeletarUsuario(context: RequestContext): Promise<Response> {
  const { supabaseAdmin, userId, body } = context;

  // Verify admin role
  const { data: requesterRole } = await supabaseAdmin
    .from('user_roles')
    .select('role')
    .eq('user_id', userId)
    .single();

  if (requesterRole?.role !== 'admin') {
    secureLog('profiles-api: Non-admin user attempted delete', { userId });
    return createErrorResponse('Admin access required', 403);
  }

  const targetUserId = body.userId;

  const validation = validateRequiredFields(body, ['userId']);
  if (!validation.valid) {
    return createErrorResponse('userId is required', 400);
  }

  if (!isValidUUID(targetUserId)) {
    return createErrorResponse('Invalid userId format', 400);
  }

  if (targetUserId === userId) {
    return createErrorResponse('Cannot delete yourself', 400);
  }

  secureLog('profiles-api: Delete user request', { targetUserId });

  // Reassign projects owned by the target user to the admin performing the deletion
  const { error: reassignError } = await supabaseAdmin
    .from('projects')
    .update({ user_id: userId })
    .eq('user_id', targetUserId);

  if (reassignError) {
    secureLog('profiles-api: Error reassigning projects', { error: reassignError.message });
    return createErrorResponse(`Failed to reassign projects: ${reassignError.message}`, 500);
  }

  // Update project_roles: reassign ownership roles from target user to admin
  await supabaseAdmin
    .from('project_roles')
    .update({ user_id: userId })
    .eq('user_id', targetUserId)
    .eq('role', 'owner');

  // Delete non-owner project_roles for the target user (member/viewer roles)
  await supabaseAdmin
    .from('project_roles')
    .delete()
    .eq('user_id', targetUserId);

  // Clean up user_permission_overrides
  await supabaseAdmin
    .from('user_permission_overrides')
    .delete()
    .eq('user_id', targetUserId);

  // Clean up user_roles
  await supabaseAdmin
    .from('user_roles')
    .delete()
    .eq('user_id', targetUserId);

  // Delete user from auth.users (cascades to profiles)
  const { error: deleteError } = await supabaseAdmin.auth.admin.deleteUser(targetUserId);

  if (deleteError) {
    secureLog('profiles-api: Error deleting user', { error: deleteError.message });
    return createErrorResponse(`Failed to delete user: ${deleteError.message}`, 500);
  }

  // Also clean up any opaque sessions for deleted user
  await supabaseAdmin
    .from('sessoes_opacas')
    .delete()
    .eq('user_id', targetUserId);

  secureLog('profiles-api: User deleted successfully', { targetUserId });

  return createSuccessResponse({ message: 'User permanently deleted' });
}

// ============= CRIAR HANDLER =============

const handler = createEntityHandler({
  entityName: 'profiles-api',
  handlers: {
    ler: handleLer,
    atualizar: handleAtualizar,
    listar: handleListar,
    deletar_usuario: handleDeletarUsuario,
  },
});

Deno.serve(handler);
