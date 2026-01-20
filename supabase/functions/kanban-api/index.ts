/**
 * KANBAN-API: Edge Function para gerenciamento de Kanban
 * 
 * Esta função gerencia todo o ciclo de vida (CRUD) das entidades:
 * - Kanban (boards)
 * - KanbanColumns (colunas)
 * - KanbanTasks (tarefas)
 * 
 * Ações disponíveis:
 * - criar: Cria board, coluna ou tarefa
 * - ler: Busca board completo com colunas e tarefas
 * - atualizar: Atualiza board, coluna ou tarefa
 * - deletar: Remove board, coluna ou tarefa
 * - listar: Lista boards de um projeto
 * 
 * SEGURANÇA:
 * - RLS é aplicado via JWT real do usuário
 * - Apenas membros do projeto podem acessar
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
  
  // Determinar tipo de entidade a criar
  const entityType = body.entityType || 'board';

  switch (entityType) {
    case 'board': {
      const validation = validateRequiredFields(body, ['projectId', 'name']);
      if (!validation.valid) {
        return createErrorResponse(`Campos obrigatórios ausentes: ${validation.missing.join(', ')}`, 400);
      }

      const { data, error } = await supabaseUser
        .from('kanban')
        .insert({
          project_id: body.projectId,
          name: body.name,
        })
        .select()
        .single();

      if (error) {
        secureLog('kanban-api: Erro ao criar board', { errorCode: error.code });
        return createErrorResponse(error.message, 400);
      }

      secureLog('kanban-api: Board criado', { boardId: data.id, userId });
      return createSuccessResponse({ data });
    }

    case 'column': {
      const validation = validateRequiredFields(body, ['kanbanId', 'title']);
      if (!validation.valid) {
        return createErrorResponse(`Campos obrigatórios ausentes: ${validation.missing.join(', ')}`, 400);
      }

      // Buscar próxima posição
      const { data: lastColumn } = await supabaseUser
        .from('kanban_columns')
        .select('position')
        .eq('kanban_id', body.kanbanId)
        .order('position', { ascending: false })
        .limit(1)
        .single();

      const nextPosition = (lastColumn?.position ?? -1) + 1;

      const { data, error } = await supabaseUser
        .from('kanban_columns')
        .insert({
          kanban_id: body.kanbanId,
          title: body.title,
          color: body.color || null,
          position: nextPosition,
        })
        .select()
        .single();

      if (error) {
        secureLog('kanban-api: Erro ao criar coluna', { errorCode: error.code });
        return createErrorResponse(error.message, 400);
      }

      secureLog('kanban-api: Coluna criada', { columnId: data.id, userId });
      return createSuccessResponse({ data });
    }

    case 'task': {
      const validation = validateRequiredFields(body, ['columnId', 'title']);
      if (!validation.valid) {
        return createErrorResponse(`Campos obrigatórios ausentes: ${validation.missing.join(', ')}`, 400);
      }

      // Buscar próxima posição
      const { data: lastTask } = await supabaseUser
        .from('kanban_tasks')
        .select('position')
        .eq('column_id', body.columnId)
        .order('position', { ascending: false })
        .limit(1)
        .single();

      const nextPosition = (lastTask?.position ?? -1) + 1;

      const { data, error } = await supabaseUser
        .from('kanban_tasks')
        .insert({
          column_id: body.columnId,
          title: body.title,
          description: body.description || null,
          priority: body.priority || 'medium',
          status: body.status || 'todo',
          color: body.color || null,
          position: nextPosition,
        })
        .select()
        .single();

      if (error) {
        secureLog('kanban-api: Erro ao criar tarefa', { errorCode: error.code });
        return createErrorResponse(error.message, 400);
      }

      secureLog('kanban-api: Tarefa criada', { taskId: data.id, userId });
      return createSuccessResponse({ data });
    }

    default:
      return createErrorResponse('Tipo de entidade inválido. Use: board, column ou task', 400);
  }
}

// ============= HANDLER: LER =============

async function handleLer(context: RequestContext): Promise<Response> {
  const { supabaseUser, body } = context;
  
  // Ler board completo com colunas e tarefas
  if (!body.id || !isValidUUID(body.id)) {
    return createErrorResponse('ID de kanban inválido', 400);
  }

  const { data, error } = await supabaseUser
    .from('kanban')
    .select(`
      *,
      kanban_columns (
        *,
        kanban_tasks (*)
      )
    `)
    .eq('id', body.id)
    .single();

  if (error) {
    secureLog('kanban-api: Erro ao ler kanban', { errorCode: error.code });
    return createErrorResponse(error.message, error.code === 'PGRST116' ? 404 : 400);
  }

  // Ordenar colunas e tarefas por posição
  if (data.kanban_columns) {
    data.kanban_columns.sort((a: any, b: any) => a.position - b.position);
    data.kanban_columns.forEach((col: any) => {
      if (col.kanban_tasks) {
        col.kanban_tasks.sort((a: any, b: any) => a.position - b.position);
      }
    });
  }

  return createSuccessResponse({ data });
}

// ============= HANDLER: ATUALIZAR =============

async function handleAtualizar(context: RequestContext): Promise<Response> {
  const { supabaseUser, userId, body } = context;
  
  const entityType = body.entityType || 'board';

  if (!body.id || !isValidUUID(body.id)) {
    return createErrorResponse('ID inválido', 400);
  }

  switch (entityType) {
    case 'board': {
      const updateData: Record<string, any> = {};
      if (body.name !== undefined) updateData.name = body.name;

      if (Object.keys(updateData).length === 0) {
        return createErrorResponse('Nenhum campo para atualizar', 400);
      }

      const { data, error } = await supabaseUser
        .from('kanban')
        .update(updateData)
        .eq('id', body.id)
        .select()
        .single();

      if (error) return createErrorResponse(error.message, 400);
      return createSuccessResponse({ data });
    }

    case 'column': {
      const updateData: Record<string, any> = {};
      if (body.title !== undefined) updateData.title = body.title;
      if (body.color !== undefined) updateData.color = body.color;
      if (body.position !== undefined) updateData.position = body.position;

      if (Object.keys(updateData).length === 0) {
        return createErrorResponse('Nenhum campo para atualizar', 400);
      }

      const { data, error } = await supabaseUser
        .from('kanban_columns')
        .update(updateData)
        .eq('id', body.id)
        .select()
        .single();

      if (error) return createErrorResponse(error.message, 400);
      return createSuccessResponse({ data });
    }

    case 'task': {
      const updateData: Record<string, any> = {};
      if (body.title !== undefined) updateData.title = body.title;
      if (body.description !== undefined) updateData.description = body.description;
      if (body.priority !== undefined) updateData.priority = body.priority;
      if (body.status !== undefined) updateData.status = body.status;
      if (body.color !== undefined) updateData.color = body.color;
      if (body.position !== undefined) updateData.position = body.position;
      if (body.columnId !== undefined) updateData.column_id = body.columnId;

      if (Object.keys(updateData).length === 0) {
        return createErrorResponse('Nenhum campo para atualizar', 400);
      }

      const { data, error } = await supabaseUser
        .from('kanban_tasks')
        .update(updateData)
        .eq('id', body.id)
        .select()
        .single();

      if (error) return createErrorResponse(error.message, 400);
      
      secureLog('kanban-api: Tarefa atualizada', { taskId: body.id, userId });
      return createSuccessResponse({ data });
    }

    default:
      return createErrorResponse('Tipo de entidade inválido', 400);
  }
}

// ============= HANDLER: DELETAR =============

async function handleDeletar(context: RequestContext): Promise<Response> {
  const { supabaseUser, userId, body } = context;
  
  const entityType = body.entityType || 'board';

  if (!body.id || !isValidUUID(body.id)) {
    return createErrorResponse('ID inválido', 400);
  }

  const table = entityType === 'board' ? 'kanban' 
              : entityType === 'column' ? 'kanban_columns' 
              : 'kanban_tasks';

  const { error } = await supabaseUser
    .from(table)
    .delete()
    .eq('id', body.id);

  if (error) {
    secureLog(`kanban-api: Erro ao deletar ${entityType}`, { errorCode: error.code });
    return createErrorResponse(error.message, 400);
  }

  secureLog(`kanban-api: ${entityType} deletado`, { id: body.id, userId });
  return createSuccessResponse({ message: `${entityType} excluído com sucesso` });
}

// ============= HANDLER: LISTAR =============

async function handleListar(context: RequestContext): Promise<Response> {
  const { supabaseUser, body } = context;
  
  if (!body.projectId || !isValidUUID(body.projectId)) {
    return createErrorResponse('ID de projeto inválido', 400);
  }

  const { data, error } = await supabaseUser
    .from('kanban')
    .select('*')
    .eq('project_id', body.projectId)
    .order('created_at', { ascending: false });

  if (error) {
    secureLog('kanban-api: Erro ao listar boards', { errorCode: error.code });
    return createErrorResponse(error.message, 400);
  }

  return createSuccessResponse({ data });
}

// ============= CRIAR HANDLER =============

const handler = createEntityHandler({
  entityName: 'kanban-api',
  handlers: {
    criar: handleCriar,
    ler: handleLer,
    atualizar: handleAtualizar,
    deletar: handleDeletar,
    listar: handleListar,
  },
});

Deno.serve(handler);
