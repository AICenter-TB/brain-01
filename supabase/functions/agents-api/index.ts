/**
 * AGENTS-API: Edge Function para gerenciamento de Agentes IA
 * 
 * Esta função gerencia todo o ciclo de vida (CRUD) da entidade Agents.
 * 
 * Ações disponíveis:
 * - criar: Cria um novo agente (admin only)
 * - ler: Busca um agente por ID
 * - atualizar: Atualiza dados de um agente (admin only)
 * - deletar: Remove um agente (admin only)
 * - listar: Lista agentes com paginação e filtros
 * 
 * SEGURANÇA:
 * - Operações de escrita restritas a admins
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

// ============= HELPERS =============

/**
 * Verifica se o usuário é admin
 */
async function isUserAdmin(context: RequestContext): Promise<boolean> {
  const { supabaseUser, userId } = context;
  
  const { data } = await supabaseUser
    .from('profiles')
    .select('user_role')
    .eq('id', userId)
    .single();
  
  return data?.user_role === 'admin';
}

// ============= HANDLER: CRIAR =============

async function handleCriar(context: RequestContext): Promise<Response> {
  const { supabaseUser, userId, body } = context;
  
  // Verificar permissão de admin
  if (!await isUserAdmin(context)) {
    return createErrorResponse('Apenas administradores podem criar agentes', 403);
  }
  
  // Validar campos obrigatórios
  const validation = validateRequiredFields(body, ['name', 'category']);
  if (!validation.valid) {
    return createErrorResponse(`Campos obrigatórios ausentes: ${validation.missing.join(', ')}`, 400);
  }

  const { data, error } = await supabaseUser
    .from('agents')
    .insert({
      name: body.name,
      category: body.category,
      description: body.description || null,
      prompt: body.prompt || null,
      icon: body.icon || null,
      icone_url: body.iconeUrl || null,
      color: body.color || null,
      capabilities: body.capabilities || [],
      agent_type: body.agentType || 'document',
      status: body.status || 'active',
    })
    .select()
    .single();

  if (error) {
    secureLog('agents-api: Erro ao criar agente', { errorCode: error.code });
    return createErrorResponse(error.message, 400);
  }

  secureLog('agents-api: Agente criado', { agentId: data.id, userId });
  return createSuccessResponse({ data });
}

// ============= HANDLER: LER =============

async function handleLer(context: RequestContext): Promise<Response> {
  const { supabaseUser, body } = context;
  
  if (!body.id || !isValidUUID(body.id)) {
    return createErrorResponse('ID de agente inválido', 400);
  }

  const { data, error } = await supabaseUser
    .from('agents')
    .select('*')
    .eq('id', body.id)
    .single();

  if (error) {
    secureLog('agents-api: Erro ao ler agente', { errorCode: error.code });
    return createErrorResponse(error.message, error.code === 'PGRST116' ? 404 : 400);
  }

  return createSuccessResponse({ data });
}

// ============= HANDLER: ATUALIZAR =============

async function handleAtualizar(context: RequestContext): Promise<Response> {
  const { supabaseUser, userId, body } = context;
  
  // Verificar permissão de admin
  if (!await isUserAdmin(context)) {
    return createErrorResponse('Apenas administradores podem atualizar agentes', 403);
  }
  
  if (!body.id || !isValidUUID(body.id)) {
    return createErrorResponse('ID de agente inválido', 400);
  }

  // Preparar dados para atualização
  const updateData: Record<string, any> = {};
  
  if (body.name !== undefined) updateData.name = body.name;
  if (body.category !== undefined) updateData.category = body.category;
  if (body.description !== undefined) updateData.description = body.description;
  if (body.prompt !== undefined) updateData.prompt = body.prompt;
  if (body.icon !== undefined) updateData.icon = body.icon;
  if (body.iconeUrl !== undefined) updateData.icone_url = body.iconeUrl;
  if (body.color !== undefined) updateData.color = body.color;
  if (body.capabilities !== undefined) updateData.capabilities = body.capabilities;
  if (body.agentType !== undefined) updateData.agent_type = body.agentType;
  if (body.status !== undefined) updateData.status = body.status;

  if (Object.keys(updateData).length === 0) {
    return createErrorResponse('Nenhum campo para atualizar', 400);
  }

  const { data, error } = await supabaseUser
    .from('agents')
    .update(updateData)
    .eq('id', body.id)
    .select()
    .single();

  if (error) {
    secureLog('agents-api: Erro ao atualizar agente', { errorCode: error.code });
    return createErrorResponse(error.message, 400);
  }

  secureLog('agents-api: Agente atualizado', { agentId: body.id, userId });
  return createSuccessResponse({ data });
}

// ============= HANDLER: DELETAR =============

async function handleDeletar(context: RequestContext): Promise<Response> {
  const { supabaseUser, userId, body } = context;
  
  // Verificar permissão de admin
  if (!await isUserAdmin(context)) {
    return createErrorResponse('Apenas administradores podem excluir agentes', 403);
  }
  
  if (!body.id || !isValidUUID(body.id)) {
    return createErrorResponse('ID de agente inválido', 400);
  }

  const { error } = await supabaseUser
    .from('agents')
    .delete()
    .eq('id', body.id);

  if (error) {
    secureLog('agents-api: Erro ao deletar agente', { errorCode: error.code });
    return createErrorResponse(error.message, 400);
  }

  secureLog('agents-api: Agente deletado', { agentId: body.id, userId });
  return createSuccessResponse({ message: 'Agente excluído com sucesso' });
}

// ============= HANDLER: LISTAR =============

async function handleListar(context: RequestContext): Promise<Response> {
  const { supabaseUser, body } = context;
  
  // Paginação
  const page = Math.max(1, body.page || 1);
  const limit = Math.min(100, Math.max(1, body.limit || 20));
  const offset = (page - 1) * limit;

  let query = supabaseUser
    .from('agents')
    .select('*', { count: 'exact' });

  // Filtros
  if (body.category) {
    query = query.eq('category', body.category);
  }
  if (body.status) {
    query = query.eq('status', body.status);
  }
  if (body.agentType) {
    query = query.eq('agent_type', body.agentType);
  }
  if (body.busca) {
    query = query.or(`name.ilike.%${body.busca}%,description.ilike.%${body.busca}%`);
  }

  // Ordenação
  query = query.order('name', { ascending: true });

  // Paginação
  query = query.range(offset, offset + limit - 1);

  const { data, error, count } = await query;

  if (error) {
    secureLog('agents-api: Erro ao listar agentes', { errorCode: error.code });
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

// ============= CRIAR HANDLER =============

const handler = createEntityHandler({
  entityName: 'agents-api',
  handlers: {
    criar: handleCriar,
    ler: handleLer,
    atualizar: handleAtualizar,
    deletar: handleDeletar,
    listar: handleListar,
  },
});

Deno.serve(handler);
