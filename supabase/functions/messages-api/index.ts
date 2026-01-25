/**
 * MESSAGES-API: Edge Function para gerenciamento de Mensagens
 * 
 * Esta função gerencia todo o ciclo de vida (CRUD) das entidades:
 * - MessageBlocks (canais/grupos)
 * - Messages (mensagens)
 * - MessageBlockMembers (membros dos canais)
 * 
 * Ações disponíveis:
 * - criar: Cria bloco, mensagem ou adiciona membro
 * - ler: Busca bloco com mensagens
 * - atualizar: Atualiza bloco ou mensagem
 * - deletar: Remove bloco, mensagem ou membro
 * - listar: Lista blocos de um projeto
 * 
 * SEGURANÇA:
 * - RLS é aplicado via JWT real do usuário
 * - Apenas membros do bloco podem ver mensagens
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

// ============= HANDLER: CRIAR =============

async function handleCriar(context: RequestContext): Promise<Response> {
  const { supabaseUser, userId, body } = context;
  
  const entityType = body.entityType || 'block';

  switch (entityType) {
    case 'block': {
      const validation = validateRequiredFields(body, ['projectId', 'name']);
      if (!validation.valid) {
        return createErrorResponse(`Campos obrigatórios ausentes: ${validation.missing.join(', ')}`, 400);
      }

      const { data, error } = await supabaseUser
        .from('message_blocks')
        .insert({
          project_id: body.projectId,
          name: body.name,
          description: body.description || null,
          icon: body.icon || null,
          color: body.color || null,
          is_general: body.isGeneral || false,
          created_by: userId,
        })
        .select()
        .single();

      if (error) {
        secureLog('messages-api: Erro ao criar bloco', { errorCode: error.code });
        return createErrorResponse(error.message, 400);
      }

      // Adicionar criador como membro
      await supabaseUser
        .from('message_block_members')
        .insert({
          block_id: data.id,
          user_id: userId,
          added_by: userId,
        });

      secureLog('messages-api: Bloco criado', { blockId: data.id, userId });
      return createSuccessResponse({ data });
    }

    case 'message': {
      const validation = validateRequiredFields(body, ['blockId', 'content']);
      if (!validation.valid) {
        return createErrorResponse(`Campos obrigatórios ausentes: ${validation.missing.join(', ')}`, 400);
      }

      const { data, error } = await supabaseUser
        .from('messages')
        .insert({
          block_id: body.blockId,
          content: body.content,
          user_id: userId,
          metadata: body.metadata || null,
        })
        .select()
        .single();

      if (error) {
        secureLog('messages-api: Erro ao criar mensagem', { errorCode: error.code });
        return createErrorResponse(error.message, 400);
      }

      secureLog('messages-api: Mensagem criada', { messageId: data.id, userId });
      return createSuccessResponse({ data });
    }

    case 'member': {
      const validation = validateRequiredFields(body, ['blockId', 'memberId']);
      if (!validation.valid) {
        return createErrorResponse(`Campos obrigatórios ausentes: ${validation.missing.join(', ')}`, 400);
      }

      const { data, error } = await supabaseUser
        .from('message_block_members')
        .insert({
          block_id: body.blockId,
          user_id: body.memberId,
          added_by: userId,
        })
        .select()
        .single();

      if (error) {
        secureLog('messages-api: Erro ao adicionar membro', { errorCode: error.code });
        return createErrorResponse(error.message, 400);
      }

      secureLog('messages-api: Membro adicionado', { blockId: body.blockId, memberId: body.memberId });
      return createSuccessResponse({ data });
    }

    default:
      return createErrorResponse('Tipo de entidade inválido. Use: block, message ou member', 400);
  }
}

// ============= HANDLER: LER =============

async function handleLer(context: RequestContext): Promise<Response> {
  const { supabaseUser, body } = context;
  
  if (!body.id || !isValidUUID(body.id)) {
    return createErrorResponse('ID de bloco inválido', 400);
  }

  // Buscar bloco com membros
  const { data: block, error: blockError } = await supabaseUser
    .from('message_blocks')
    .select(`
      *,
      message_block_members (
        *,
        profiles:user_id (id, display_name, email, foto_perfil)
      )
    `)
    .eq('id', body.id)
    .single();

  if (blockError) {
    secureLog('messages-api: Erro ao ler bloco', { errorCode: blockError.code });
    return createErrorResponse(blockError.message, blockError.code === 'PGRST116' ? 404 : 400);
  }

  // Buscar mensagens com paginação
  const page = Math.max(1, body.page || 1);
  const limit = Math.min(100, Math.max(1, body.limit || 50));
  const offset = (page - 1) * limit;

  const { data: messages, error: messagesError, count } = await supabaseUser
    .from('messages')
    .select(`
      *,
      profiles:user_id (id, display_name, email, foto_perfil)
    `, { count: 'exact' })
    .eq('block_id', body.id)
    .order('created_at', { ascending: false })
    .range(offset, offset + limit - 1);

  if (messagesError) {
    secureLog('messages-api: Erro ao ler mensagens', { errorCode: messagesError.code });
    return createErrorResponse(messagesError.message, 400);
  }

  return createSuccessResponse({
    data: {
      ...block,
      messages,
    },
    pagination: {
      page,
      limit,
      total: count || 0,
      totalPages: Math.ceil((count || 0) / limit),
    },
  });
}

// ============= HANDLER: ATUALIZAR =============

async function handleAtualizar(context: RequestContext): Promise<Response> {
  const { supabaseUser, userId, body } = context;
  
  const entityType = body.entityType || 'block';

  if (!body.id || !isValidUUID(body.id)) {
    return createErrorResponse('ID inválido', 400);
  }

  switch (entityType) {
    case 'block': {
      const updateData: Record<string, any> = {};
      if (body.name !== undefined) updateData.name = body.name;
      if (body.description !== undefined) updateData.description = body.description;
      if (body.icon !== undefined) updateData.icon = body.icon;
      if (body.color !== undefined) updateData.color = body.color;

      if (Object.keys(updateData).length === 0) {
        return createErrorResponse('Nenhum campo para atualizar', 400);
      }

      const { data, error } = await supabaseUser
        .from('message_blocks')
        .update(updateData)
        .eq('id', body.id)
        .select()
        .single();

      if (error) return createErrorResponse(error.message, 400);
      
      secureLog('messages-api: Bloco atualizado', { blockId: body.id, userId });
      return createSuccessResponse({ data });
    }

    case 'message': {
      const updateData: Record<string, any> = {};
      if (body.content !== undefined) updateData.content = body.content;

      if (Object.keys(updateData).length === 0) {
        return createErrorResponse('Nenhum campo para atualizar', 400);
      }

      // Verificar se é o autor da mensagem
      const { data: message } = await supabaseUser
        .from('messages')
        .select('user_id')
        .eq('id', body.id)
        .single();

      if (!message || message.user_id !== userId) {
        return createErrorResponse('Apenas o autor pode editar a mensagem', 403);
      }

      const { data, error } = await supabaseUser
        .from('messages')
        .update(updateData)
        .eq('id', body.id)
        .select()
        .single();

      if (error) return createErrorResponse(error.message, 400);
      
      secureLog('messages-api: Mensagem atualizada', { messageId: body.id, userId });
      return createSuccessResponse({ data });
    }

    default:
      return createErrorResponse('Tipo de entidade inválido', 400);
  }
}

// ============= HANDLER: DELETAR =============

async function handleDeletar(context: RequestContext): Promise<Response> {
  const { supabaseUser, userId, body } = context;
  
  const entityType = body.entityType || 'block';

  if (!body.id || !isValidUUID(body.id)) {
    return createErrorResponse('ID inválido', 400);
  }

  switch (entityType) {
    case 'block': {
      // Verificar se é o criador do bloco
      const { data: block } = await supabaseUser
        .from('message_blocks')
        .select('created_by')
        .eq('id', body.id)
        .single();

      if (!block || block.created_by !== userId) {
        return createErrorResponse('Apenas o criador pode excluir o bloco', 403);
      }

      const { error } = await supabaseUser
        .from('message_blocks')
        .delete()
        .eq('id', body.id);

      if (error) return createErrorResponse(error.message, 400);
      
      secureLog('messages-api: Bloco deletado', { blockId: body.id, userId });
      return createSuccessResponse({ message: 'Bloco excluído com sucesso' });
    }

    case 'message': {
      // Verificar se é o autor da mensagem
      const { data: message } = await supabaseUser
        .from('messages')
        .select('user_id')
        .eq('id', body.id)
        .single();

      if (!message || message.user_id !== userId) {
        return createErrorResponse('Apenas o autor pode excluir a mensagem', 403);
      }

      const { error } = await supabaseUser
        .from('messages')
        .delete()
        .eq('id', body.id);

      if (error) return createErrorResponse(error.message, 400);
      
      secureLog('messages-api: Mensagem deletada', { messageId: body.id, userId });
      return createSuccessResponse({ message: 'Mensagem excluída com sucesso' });
    }

    case 'member': {
      if (!body.memberId || !isValidUUID(body.memberId)) {
        return createErrorResponse('ID de membro inválido', 400);
      }

      const { error } = await supabaseUser
        .from('message_block_members')
        .delete()
        .eq('block_id', body.id)
        .eq('user_id', body.memberId);

      if (error) return createErrorResponse(error.message, 400);
      
      secureLog('messages-api: Membro removido', { blockId: body.id, memberId: body.memberId });
      return createSuccessResponse({ message: 'Membro removido com sucesso' });
    }

    default:
      return createErrorResponse('Tipo de entidade inválido', 400);
  }
}

// ============= HANDLER: LISTAR =============

async function handleListar(context: RequestContext): Promise<Response> {
  const { supabaseUser, userId, body } = context;
  
  if (!body.projectId || !isValidUUID(body.projectId)) {
    return createErrorResponse('ID de projeto inválido', 400);
  }

  // Listar blocos onde o usuário é membro
  const { data, error } = await supabaseUser
    .from('message_blocks')
    .select(`
      *,
      message_block_members!inner (user_id)
    `)
    .eq('project_id', body.projectId)
    .eq('message_block_members.user_id', userId)
    .order('updated_at', { ascending: false });

  if (error) {
    secureLog('messages-api: Erro ao listar blocos', { errorCode: error.code });
    return createErrorResponse(error.message, 400);
  }

  return createSuccessResponse({ data });
}

// ============= HANDLERS ESPECÍFICOS PARA AÇÕES =============

async function handleListBlocks(context: RequestContext): Promise<Response> {
  const { supabaseUser, body } = context;
  
  if (!body.project_id || !isValidUUID(body.project_id)) {
    return createErrorResponse('ID de projeto inválido', 400);
  }

  const { data, error } = await supabaseUser
    .from('message_blocks')
    .select('*')
    .eq('project_id', body.project_id)
    .order('is_general', { ascending: false });

  if (error) {
    secureLog('messages-api: Erro ao listar blocos', { errorCode: error.code });
    return createErrorResponse(error.message, 400);
  }

  return createSuccessResponse({ data });
}

async function handleCreateBlock(context: RequestContext): Promise<Response> {
  const { supabaseUser, userId, body } = context;

  const validation = validateRequiredFields(body, ['project_id', 'name']);
  if (!validation.valid) {
    return createErrorResponse(`Campos obrigatórios ausentes: ${validation.missing.join(', ')}`, 400);
  }

  const { data, error } = await supabaseUser
    .from('message_blocks')
    .insert({
      project_id: body.project_id,
      name: body.name,
      description: body.description || null,
      icon: body.icon || null,
      color: body.color || null,
      is_general: body.is_general || false,
      position_x: body.position_x || 0,
      position_y: body.position_y || 0,
      created_by: userId,
    })
    .select()
    .single();

  if (error) {
    secureLog('messages-api: Erro ao criar bloco', { errorCode: error.code });
    return createErrorResponse(error.message, 400);
  }

  // Adicionar criador como membro
  await supabaseUser
    .from('message_block_members')
    .insert({
      block_id: data.id,
      user_id: userId,
      added_by: userId,
    });

  secureLog('messages-api: Bloco criado', { blockId: data.id, userId });
  return createSuccessResponse({ data });
}

async function handleUpdateBlock(context: RequestContext): Promise<Response> {
  const { supabaseUser, userId, body } = context;
  
  if (!body.id || !isValidUUID(body.id)) {
    return createErrorResponse('ID inválido', 400);
  }

  const updateData: Record<string, any> = { updated_at: new Date().toISOString() };
  if (body.name !== undefined) updateData.name = body.name;
  if (body.description !== undefined) updateData.description = body.description;
  if (body.icon !== undefined) updateData.icon = body.icon;
  if (body.color !== undefined) updateData.color = body.color;
  if (body.position_x !== undefined) updateData.position_x = body.position_x;
  if (body.position_y !== undefined) updateData.position_y = body.position_y;

  const { data, error } = await supabaseUser
    .from('message_blocks')
    .update(updateData)
    .eq('id', body.id)
    .select()
    .single();

  if (error) return createErrorResponse(error.message, 400);
  
  secureLog('messages-api: Bloco atualizado', { blockId: body.id, userId });
  return createSuccessResponse({ data });
}

async function handleListMessages(context: RequestContext): Promise<Response> {
  const { supabaseUser, body } = context;
  
  if (!body.block_id || !isValidUUID(body.block_id)) {
    return createErrorResponse('ID de bloco inválido', 400);
  }

  const limit = Math.min(100, Math.max(1, body.limit || 100));

  const { data, error } = await supabaseUser
    .from('messages')
    .select('*')
    .eq('block_id', body.block_id)
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) {
    secureLog('messages-api: Erro ao listar mensagens', { errorCode: error.code });
    return createErrorResponse(error.message, 400);
  }

  // Buscar profiles separadamente
  const userIds = [...new Set(data?.map(m => m.user_id) || [])];
  if (userIds.length > 0) {
    const { data: profiles } = await supabaseUser
      .from('profiles')
      .select('id, display_name, email, foto_perfil')
      .in('id', userIds);
    
    const messagesWithProfiles = data?.map(msg => ({
      ...msg,
      profiles: profiles?.find(p => p.id === msg.user_id)
    }));
    
    return createSuccessResponse({ data: messagesWithProfiles });
  }

  return createSuccessResponse({ data });
}

async function handleCreateMessage(context: RequestContext): Promise<Response> {
  const { supabaseUser, supabaseAdmin, userId, body } = context;

  const validation = validateRequiredFields(body, ['block_id', 'content']);
  if (!validation.valid) {
    return createErrorResponse(`Campos obrigatórios ausentes: ${validation.missing.join(', ')}`, 400);
  }

  // Verificar se o usuário é membro do bloco antes de inserir
  const { data: membership } = await supabaseAdmin
    .from('message_block_members')
    .select('id')
    .eq('block_id', body.block_id)
    .eq('user_id', userId)
    .maybeSingle();

  if (!membership) {
    // Se não é membro, tentar adicionar automaticamente (para donos do projeto)
    const { data: block } = await supabaseAdmin
      .from('message_blocks')
      .select('project_id')
      .eq('id', body.block_id)
      .single();

    if (block) {
      // Verificar se é dono ou PM/PO do projeto
      const { data: project } = await supabaseAdmin
        .from('projects')
        .select('user_id, pm_po_id')
        .eq('id', block.project_id)
        .single();

      const isOwnerOrPM = project && (project.user_id === userId || project.pm_po_id === userId);

      // Verificar se é admin
      const { data: userRole } = await supabaseAdmin
        .from('user_roles')
        .select('role')
        .eq('user_id', userId)
        .eq('role', 'admin')
        .maybeSingle();

      if (isOwnerOrPM || userRole) {
        // Adicionar como membro automaticamente
        await supabaseAdmin
          .from('message_block_members')
          .insert({
            block_id: body.block_id,
            user_id: userId,
            added_by: userId,
          });
        secureLog('messages-api: Usuário adicionado como membro automaticamente', { blockId: body.block_id, userId });
      } else {
        return createErrorResponse('Você não é membro deste bloco de mensagens', 403);
      }
    } else {
      return createErrorResponse('Bloco não encontrado', 404);
    }
  }

  // Usar supabaseAdmin para bypass RLS já que verificamos a permissão manualmente
  const { data, error } = await supabaseAdmin
    .from('messages')
    .insert({
      block_id: body.block_id,
      content: body.content,
      user_id: userId,
      metadata: body.metadata || null,
    })
    .select()
    .single();

  if (error) {
    secureLog('messages-api: Erro ao criar mensagem', { errorCode: error.code });
    return createErrorResponse(error.message, 400);
  }

  secureLog('messages-api: Mensagem criada', { messageId: data.id, userId });
  return createSuccessResponse({ data });
}

async function handleListMembers(context: RequestContext): Promise<Response> {
  const { supabaseUser, body } = context;
  
  if (!body.block_id || !isValidUUID(body.block_id)) {
    return createErrorResponse('ID de bloco inválido', 400);
  }

  const { data, error } = await supabaseUser
    .from('message_block_members')
    .select('*')
    .eq('block_id', body.block_id);

  if (error) {
    secureLog('messages-api: Erro ao listar membros', { errorCode: error.code });
    return createErrorResponse(error.message, 400);
  }

  // Buscar profiles separadamente
  const userIds = [...new Set(data?.map(m => m.user_id) || [])];
  if (userIds.length > 0) {
    const { data: profiles } = await supabaseUser
      .from('profiles')
      .select('id, display_name, email, foto_perfil')
      .in('id', userIds);
    
    const membersWithProfiles = data?.map(member => ({
      ...member,
      profiles: profiles?.find(p => p.id === member.user_id)
    }));
    
    return createSuccessResponse({ data: membersWithProfiles });
  }

  return createSuccessResponse({ data });
}

async function handleAddMember(context: RequestContext): Promise<Response> {
  const { supabaseUser, userId, body } = context;

  const validation = validateRequiredFields(body, ['block_id', 'user_id']);
  if (!validation.valid) {
    return createErrorResponse(`Campos obrigatórios ausentes: ${validation.missing.join(', ')}`, 400);
  }

  // Buscar bloco para pegar project_id
  const { data: block } = await supabaseUser
    .from('message_blocks')
    .select('project_id')
    .eq('id', body.block_id)
    .single();

  if (!block) {
    return createErrorResponse('Bloco não encontrado', 404);
  }

  // Adicionar membro
  const { data, error } = await supabaseUser
    .from('message_block_members')
    .insert({
      block_id: body.block_id,
      user_id: body.user_id,
      added_by: userId,
    })
    .select()
    .single();

  if (error) {
    secureLog('messages-api: Erro ao adicionar membro', { errorCode: error.code });
    return createErrorResponse(error.message, 400);
  }

  // Verificar/criar role no projeto
  const { data: existingRole } = await supabaseUser
    .from('project_roles')
    .select('id')
    .eq('project_id', block.project_id)
    .eq('user_id', body.user_id)
    .maybeSingle();

  if (!existingRole) {
    await supabaseUser.from('project_roles').insert({
      project_id: block.project_id,
      user_id: body.user_id,
      role: 'member',
      assigned_by: userId
    });
  }

  secureLog('messages-api: Membro adicionado', { blockId: body.block_id, memberId: body.user_id });
  return createSuccessResponse({ data });
}

async function handleRemoveMember(context: RequestContext): Promise<Response> {
  const { supabaseUser, body } = context;

  const validation = validateRequiredFields(body, ['block_id', 'user_id']);
  if (!validation.valid) {
    return createErrorResponse(`Campos obrigatórios ausentes: ${validation.missing.join(', ')}`, 400);
  }

  const { error } = await supabaseUser
    .from('message_block_members')
    .delete()
    .eq('block_id', body.block_id)
    .eq('user_id', body.user_id);

  if (error) {
    return createErrorResponse(error.message, 400);
  }
  
  secureLog('messages-api: Membro removido', { blockId: body.block_id, memberId: body.user_id });
  return createSuccessResponse({ message: 'Membro removido com sucesso' });
}

async function handleUpdateMemberPosition(context: RequestContext): Promise<Response> {
  const { supabaseUser, body } = context;

  const validation = validateRequiredFields(body, ['block_id', 'user_id', 'position_x', 'position_y']);
  if (!validation.valid) {
    return createErrorResponse(`Campos obrigatórios ausentes: ${validation.missing.join(', ')}`, 400);
  }

  const { error } = await supabaseUser
    .from('message_block_members')
    .update({ position_x: body.position_x, position_y: body.position_y })
    .eq('block_id', body.block_id)
    .eq('user_id', body.user_id);

  if (error) {
    return createErrorResponse(error.message, 400);
  }
  
  return createSuccessResponse({ message: 'Posição do membro atualizada' });
}

async function handleCreateNotifications(context: RequestContext): Promise<Response> {
  const { supabaseUser, body } = context;

  const validation = validateRequiredFields(body, ['message_id', 'block_id', 'user_ids']);
  if (!validation.valid) {
    return createErrorResponse(`Campos obrigatórios ausentes: ${validation.missing.join(', ')}`, 400);
  }

  const notifications = body.user_ids.map((userId: string) => ({
    message_id: body.message_id,
    block_id: body.block_id,
    user_id: userId
  }));

  const { error } = await supabaseUser
    .from('message_notifications')
    .insert(notifications);

  if (error) {
    secureLog('messages-api: Erro ao criar notificações', { errorCode: error.code });
    return createErrorResponse(error.message, 400);
  }
  
  secureLog('messages-api: Notificações criadas', { count: notifications.length });
  return createSuccessResponse({ message: `${notifications.length} notificações criadas` });
}

// ============= HANDLER PRINCIPAL COM AÇÕES MAPEADAS =============

async function routeAction(context: RequestContext): Promise<Response> {
  const { body } = context;
  const action = body.action;
  
  switch (action) {
    // Blocos
    case 'list_blocks':
      return handleListBlocks(context);
    case 'read_block':
      return handleLer(context);
    case 'create_block':
      return handleCreateBlock(context);
    case 'update_block':
      return handleUpdateBlock(context);
    case 'delete_block':
      return handleDeletar({ ...context, body: { ...body, entityType: 'block', id: body.id } });
    
    // Mensagens
    case 'list_messages':
      return handleListMessages(context);
    case 'create_message':
      return handleCreateMessage(context);
    case 'delete_message':
      return handleDeletar({ ...context, body: { ...body, entityType: 'message', id: body.id } });
    
    // Membros
    case 'list_members':
      return handleListMembers(context);
    case 'add_member':
      return handleAddMember(context);
    case 'remove_member':
      return handleRemoveMember(context);
    case 'update_member_position':
      return handleUpdateMemberPosition(context);
    
    // Notificações
    case 'create_notifications':
      return handleCreateNotifications(context);
    
    // Ações legadas (mapeamento para handlers existentes)
    case 'criar':
      return handleCriar(context);
    case 'ler':
      return handleLer(context);
    case 'atualizar':
      return handleAtualizar(context);
    case 'deletar':
      return handleDeletar(context);
    case 'listar':
      return handleListar(context);
    
    default:
      return createErrorResponse(`Ação desconhecida: ${action}`, 400);
  }
}

// ============= CRIAR HANDLER =============

const handler = createEntityHandler({
  entityName: 'messages-api',
  handlers: {
    // Router central que mapeia ações
    criar: routeAction,
    ler: routeAction,
    atualizar: routeAction,
    deletar: routeAction,
    listar: routeAction,
    // Todas as ações passam pelo router
    list_blocks: routeAction,
    read_block: routeAction,
    create_block: routeAction,
    update_block: routeAction,
    delete_block: routeAction,
    list_messages: routeAction,
    create_message: routeAction,
    delete_message: routeAction,
    list_members: routeAction,
    add_member: routeAction,
    remove_member: routeAction,
    update_member_position: routeAction,
    create_notifications: routeAction,
  },
});

Deno.serve(handler);
