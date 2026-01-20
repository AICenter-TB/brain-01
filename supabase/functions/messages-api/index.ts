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

// ============= CRIAR HANDLER =============

const handler = createEntityHandler({
  entityName: 'messages-api',
  handlers: {
    criar: handleCriar,
    ler: handleLer,
    atualizar: handleAtualizar,
    deletar: handleDeletar,
    listar: handleListar,
  },
});

Deno.serve(handler);
