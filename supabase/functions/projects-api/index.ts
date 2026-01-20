/**
 * PROJECTS-API: Edge Function para gerenciamento de Projetos
 * 
 * Esta função gerencia todo o ciclo de vida (CRUD) da entidade Projetos.
 * 
 * Ações disponíveis:
 * - criar: Cria um novo projeto
 * - ler: Busca um projeto por ID
 * - atualizar: Atualiza dados de um projeto
 * - deletar: Remove um projeto
 * - listar: Lista projetos do usuário com paginação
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

// ============= HANDLER: CRIAR =============

async function handleCriar(context: RequestContext): Promise<Response> {
  const { supabaseUser, userId, body } = context;
  
  // Validar campos obrigatórios
  const validation = validateRequiredFields(body, ['nome']);
  if (!validation.valid) {
    return createErrorResponse(`Campos obrigatórios ausentes: ${validation.missing.join(', ')}`, 400);
  }

  // Criar projeto
  const { data, error } = await supabaseUser
    .from('projects')
    .insert({
      nome: body.nome,
      descricao: body.descricao || null,
      cliente: body.cliente || null,
      tipo_projeto: body.tipoProjeto || null,
      status: body.status || 'draft',
      user_id: userId,
      pm_po_id: body.pmPoId || null,
    })
    .select()
    .single();

  if (error) {
    secureLog('projects-api: Erro ao criar projeto', { errorCode: error.code });
    return createErrorResponse(error.message, 400);
  }

  // Criar role de owner para o criador
  await supabaseUser
    .from('project_roles')
    .insert({
      project_id: data.id,
      user_id: userId,
      role: 'owner',
      assigned_by: userId,
    });

  secureLog('projects-api: Projeto criado', { projectId: data.id, userId });
  return createSuccessResponse({ data });
}

// ============= HANDLER: LER =============

async function handleLer(context: RequestContext): Promise<Response> {
  const { supabaseUser, body } = context;
  
  // Validar ID
  if (!body.id || !isValidUUID(body.id)) {
    return createErrorResponse('ID de projeto inválido', 400);
  }

  // Buscar projeto com dados relacionados
  const { data, error } = await supabaseUser
    .from('projects')
    .select(`
      *,
      project_stages(*),
      project_team_members(*),
      project_objectives(*),
      project_priorities(*),
      project_scope_areas(*),
      project_preferences(*),
      project_roles(*)
    `)
    .eq('id', body.id)
    .single();

  if (error) {
    secureLog('projects-api: Erro ao ler projeto', { errorCode: error.code });
    return createErrorResponse(error.message, error.code === 'PGRST116' ? 404 : 400);
  }

  return createSuccessResponse({ data });
}

// ============= HANDLER: ATUALIZAR =============

async function handleAtualizar(context: RequestContext): Promise<Response> {
  const { supabaseUser, userId, body } = context;
  
  // Validar ID
  if (!body.id || !isValidUUID(body.id)) {
    return createErrorResponse('ID de projeto inválido', 400);
  }

  // Preparar dados para atualização (apenas campos permitidos)
  const updateData: Record<string, any> = {};
  
  if (body.nome !== undefined) updateData.nome = body.nome;
  if (body.descricao !== undefined) updateData.descricao = body.descricao;
  if (body.cliente !== undefined) updateData.cliente = body.cliente;
  if (body.tipoProjeto !== undefined) updateData.tipo_projeto = body.tipoProjeto;
  if (body.status !== undefined) updateData.status = body.status;
  if (body.pmPoId !== undefined) updateData.pm_po_id = body.pmPoId;

  if (Object.keys(updateData).length === 0) {
    return createErrorResponse('Nenhum campo para atualizar', 400);
  }

  // Atualizar projeto (RLS garante permissão)
  const { data, error } = await supabaseUser
    .from('projects')
    .update(updateData)
    .eq('id', body.id)
    .select()
    .single();

  if (error) {
    secureLog('projects-api: Erro ao atualizar projeto', { errorCode: error.code });
    return createErrorResponse(error.message, 400);
  }

  secureLog('projects-api: Projeto atualizado', { projectId: body.id, userId });
  return createSuccessResponse({ data });
}

// ============= HANDLER: DELETAR =============

async function handleDeletar(context: RequestContext): Promise<Response> {
  const { supabaseUser, userId, body } = context;
  
  // Validar ID
  if (!body.id || !isValidUUID(body.id)) {
    return createErrorResponse('ID de projeto inválido', 400);
  }

  // Verificar se usuário é owner do projeto
  const { data: roleData } = await supabaseUser
    .from('project_roles')
    .select('role')
    .eq('project_id', body.id)
    .eq('user_id', userId)
    .single();

  if (!roleData || roleData.role !== 'owner') {
    return createErrorResponse('Apenas o proprietário pode excluir o projeto', 403);
  }

  // Deletar projeto (cascade deleta registros relacionados via FK)
  const { error } = await supabaseUser
    .from('projects')
    .delete()
    .eq('id', body.id);

  if (error) {
    secureLog('projects-api: Erro ao deletar projeto', { errorCode: error.code });
    return createErrorResponse(error.message, 400);
  }

  secureLog('projects-api: Projeto deletado', { projectId: body.id, userId });
  return createSuccessResponse({ message: 'Projeto excluído com sucesso' });
}

// ============= HANDLER: LISTAR =============

async function handleListar(context: RequestContext): Promise<Response> {
  const { supabaseUser, body } = context;
  
  // Paginação (padrão: 20 itens)
  const page = Math.max(1, body.page || 1);
  const limit = Math.min(100, Math.max(1, body.limit || 20));
  const offset = (page - 1) * limit;

  // Query base
  let query = supabaseUser
    .from('projects')
    .select('*, project_stages(count)', { count: 'exact' });

  // Filtros opcionais
  if (body.status) {
    query = query.eq('status', body.status);
  }
  if (body.cliente) {
    query = query.ilike('cliente', `%${body.cliente}%`);
  }
  if (body.busca) {
    query = query.or(`nome.ilike.%${body.busca}%,descricao.ilike.%${body.busca}%`);
  }

  // Ordenação
  const orderBy = body.orderBy || 'created_at';
  const orderAsc = body.orderAsc ?? false;
  query = query.order(orderBy, { ascending: orderAsc });

  // Paginação
  query = query.range(offset, offset + limit - 1);

  const { data, error, count } = await query;

  if (error) {
    secureLog('projects-api: Erro ao listar projetos', { errorCode: error.code });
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
  entityName: 'projects-api',
  handlers: {
    criar: handleCriar,
    ler: handleLer,
    atualizar: handleAtualizar,
    deletar: handleDeletar,
    listar: handleListar,
  },
});

Deno.serve(handler);
