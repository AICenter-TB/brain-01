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
 * - Usa supabaseAdmin para evitar JWT expired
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
 * Verifica se o usuário é admin usando supabaseAdmin para evitar JWT expired
 */
async function isUserAdmin(context: RequestContext): Promise<boolean> {
  const { supabaseAdmin, userId } = context;
  
  const { data } = await supabaseAdmin
    .from('profiles')
    .select('user_role')
    .eq('id', userId)
    .single();
  
  return data?.user_role === 'admin';
}

// ============= HANDLER: CRIAR =============

async function handleCriar(context: RequestContext): Promise<Response> {
  const { supabaseAdmin, userId, body } = context;
  
  // Verificar permissão de admin
  if (!await isUserAdmin(context)) {
    return createErrorResponse('Apenas administradores podem criar agentes', 403);
  }
  
  // Validar campos obrigatórios
  const validation = validateRequiredFields(body, ['name', 'category']);
  if (!validation.valid) {
    return createErrorResponse(`Campos obrigatórios ausentes: ${validation.missing.join(', ')}`, 400);
  }

  const { data, error } = await supabaseAdmin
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
      is_plus: body.is_plus || false,
      plus_dependencies: body.plus_dependencies || [],
      external_prompts: body.external_prompts || {},
    })
    .select()
    .single();

  if (error) {
    secureLog('agents-api: Erro ao criar agente', { errorCode: error.code });
    return createErrorResponse(error.message, 400);
  }

  secureLog('agents-api: Agente criado', { agentId: data.id, odontologoId: userId });
  return createSuccessResponse({ data });
}

// ============= HANDLER: LER =============

async function handleLer(context: RequestContext): Promise<Response> {
  const { supabaseAdmin, body } = context;
  
  if (!body.id || !isValidUUID(body.id)) {
    return createErrorResponse('ID de agente inválido', 400);
  }

  const { data, error } = await supabaseAdmin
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
  const { supabaseAdmin, userId, body } = context;
  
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
  if (body.is_plus !== undefined) updateData.is_plus = body.is_plus;
  if (body.plus_dependencies !== undefined) updateData.plus_dependencies = body.plus_dependencies;
  if (body.external_prompts !== undefined) updateData.external_prompts = body.external_prompts;

  if (Object.keys(updateData).length === 0) {
    return createErrorResponse('Nenhum campo para atualizar', 400);
  }

  const { data, error } = await supabaseAdmin
    .from('agents')
    .update(updateData)
    .eq('id', body.id)
    .select()
    .single();

  if (error) {
    secureLog('agents-api: Erro ao atualizar agente', { errorCode: error.code });
    return createErrorResponse(error.message, 400);
  }

  secureLog('agents-api: Agente atualizado', { agentId: body.id, odontologoId: userId });
  return createSuccessResponse({ data });
}

// ============= HANDLER: DELETAR =============

async function handleDeletar(context: RequestContext): Promise<Response> {
  const { supabaseAdmin, userId, body } = context;
  
  // Verificar permissão de admin
  if (!await isUserAdmin(context)) {
    return createErrorResponse('Apenas administradores podem excluir agentes', 403);
  }
  
  if (!body.id || !isValidUUID(body.id)) {
    return createErrorResponse('ID de agente inválido', 400);
  }

  const { error } = await supabaseAdmin
    .from('agents')
    .delete()
    .eq('id', body.id);

  if (error) {
    secureLog('agents-api: Erro ao deletar agente', { errorCode: error.code });
    return createErrorResponse(error.message, 400);
  }

  secureLog('agents-api: Agente deletado', { agentId: body.id, odontologoId: userId });
  return createSuccessResponse({ message: 'Agente excluído com sucesso' });
}

// ============= HANDLER: LISTAR =============

async function handleListar(context: RequestContext): Promise<Response> {
  const { supabaseAdmin, body } = context;
  
  // Paginação
  const page = Math.max(1, body.page || 1);
  const limit = Math.min(100, Math.max(1, body.limit || 20));
  const offset = (page - 1) * limit;

  let query = supabaseAdmin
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

// ============= CHAT MESSAGES HANDLERS =============

async function handleListChatMessages(context: RequestContext): Promise<Response> {
  const { supabaseAdmin, body } = context;
  
  if (!body.project_id || !isValidUUID(body.project_id)) {
    return createErrorResponse('ID de projeto inválido', 400);
  }
  if (!body.agent_id || !isValidUUID(body.agent_id)) {
    return createErrorResponse('ID de agente inválido', 400);
  }

  const { data, error } = await supabaseAdmin
    .from('agent_chat_messages')
    .select('*')
    .eq('project_id', body.project_id)
    .eq('agent_id', body.agent_id)
    .order('created_at', { ascending: true });

  if (error) {
    secureLog('agents-api: Erro ao listar mensagens do chat', { errorCode: error.code });
    return createErrorResponse(error.message, 400);
  }

  return createSuccessResponse({ data });
}

async function handleCreateChatMessage(context: RequestContext): Promise<Response> {
  const { supabaseAdmin, userId, body } = context;
  
  const validation = validateRequiredFields(body, ['project_id', 'agent_id', 'role', 'content']);
  if (!validation.valid) {
    return createErrorResponse(`Campos obrigatórios ausentes: ${validation.missing.join(', ')}`, 400);
  }

  const { data, error } = await supabaseAdmin
    .from('agent_chat_messages')
    .insert({
      project_id: body.project_id,
      agent_id: body.agent_id,
      user_id: userId,
      role: body.role,
      content: body.content,
      selected_documents: body.selected_documents || null,
    })
    .select()
    .single();

  if (error) {
    secureLog('agents-api: Erro ao criar mensagem do chat', { errorCode: error.code });
    return createErrorResponse(error.message, 400);
  }

  return createSuccessResponse({ data });
}

async function handleDeleteChatMessages(context: RequestContext): Promise<Response> {
  const { supabaseAdmin, userId, body } = context;
  
  if (!body.project_id || !isValidUUID(body.project_id)) {
    return createErrorResponse('ID de projeto inválido', 400);
  }
  if (!body.agent_id || !isValidUUID(body.agent_id)) {
    return createErrorResponse('ID de agente inválido', 400);
  }

  const { error } = await supabaseAdmin
    .from('agent_chat_messages')
    .delete()
    .eq('project_id', body.project_id)
    .eq('agent_id', body.agent_id);

  if (error) {
    secureLog('agents-api: Erro ao deletar mensagens do chat', { errorCode: error.code });
    return createErrorResponse(error.message, 400);
  }

  secureLog('agents-api: Chat deletado', { projectId: body.project_id, agentId: body.agent_id, odontologoId: userId });
  return createSuccessResponse({ message: 'Chat excluído com sucesso' });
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
    // Chat messages
    list_chat_messages: handleListChatMessages,
    create_chat_message: handleCreateChatMessage,
    delete_chat_messages: handleDeleteChatMessages,
  },
});

Deno.serve(handler);
