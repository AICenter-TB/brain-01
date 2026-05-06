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
import { ensureProjectFolder, ensureDeliverableTaskFolder, deleteSharePointFolder, uploadFileToSharePoint, generateProjectSheetContent, getSharePointAccessToken } from '../_shared/sharepointHelper.ts';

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

  // Criar pasta do projeto no SharePoint usando a estrutura V2:
  // 03. Projects / [Cliente | _Sem Cliente] / [Ano de criação] / [Nome do Projeto]
  // Inclui automaticamente a subpasta "Documentos do Setup".
  try {
    const createdYear = data?.created_at
      ? new Date(data.created_at).getUTCFullYear()
      : new Date().getUTCFullYear();

    const spResult = await ensureProjectFolder({
      projectName: body.nome,
      clientName: body.cliente || undefined,
      structureVersion: 'v2',
      year: createdYear,
    });

    secureLog('projects-api: Pasta criada no SharePoint (v2)', {
      projectId: data.id,
      driveId: spResult.driveId,
      clientFolderId: spResult.clientFolderId,
      yearFolderId: spResult.yearFolderId,
      projectFolderId: spResult.projectFolderId,
      setupFolderId: spResult.setupFolderId,
    });

    await supabaseUser
      .from('projects')
      .update({
        sharepoint_folder_id: spResult.projectFolderId,
        sharepoint_drive_id: spResult.driveId,
        sharepoint_setup_folder_id: spResult.setupFolderId,
        sharepoint_client_folder_id: spResult.clientFolderId,
        sharepoint_year_folder_id: spResult.yearFolderId,
        sharepoint_structure_version: 'v2',
      })
      .eq('id', data.id);

  } catch (spError) {
    secureLog('projects-api: AVISO - Erro ao criar pasta no SharePoint (não-crítico)', {
      error: (spError as Error).message
    });
  }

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

// ============= HANDLER: LISTAR_ADMIN =============

async function handleListarAdmin(context: RequestContext): Promise<Response> {
  const { supabaseAdmin, userId, body } = context;

  // Verificar se usuário é admin (roles ficam em tabela separada)
  const { data: roles, error: rolesError } = await supabaseAdmin
    .from('user_roles')
    .select('role')
    .eq('user_id', userId);

  if (rolesError) {
    secureLog('projects-api: Erro ao verificar role admin', { errorCode: rolesError.code });
    return createErrorResponse('Erro ao verificar permissões', 400);
  }

  const isAdmin = (roles || []).some((r: any) => r.role === 'admin');
  if (!isAdmin) {
    return createErrorResponse('Acesso negado', 403);
  }

  const page = Math.max(1, body.page || 1);
  const limit = Math.min(100, Math.max(1, body.limit || 20));
  const offset = (page - 1) * limit;

  let query = supabaseAdmin
    .from('projects')
    .select('id, nome, cliente, status, tipo_projeto, created_at, user_id, pm_po_id, project_team_members(id, nome, email, cargo, papel)', { count: 'exact' });

  // Filtro de busca
  if (body.busca) {
    query = query.or(`nome.ilike.%${body.busca}%,cliente.ilike.%${body.busca}%`);
  }

  query = query.order('created_at', { ascending: false }).range(offset, offset + limit - 1);

  const { data, error, count } = await query;

  if (error) {
    secureLog('projects-api: Erro ao listar projetos (admin)', { errorCode: error.code });
    return createErrorResponse(error.message, 400);
  }

  // Buscar perfis dos owners e pm/po para exibir nome/foto
  const userIds = new Set<string>();
  (data || []).forEach((p: any) => {
    if (p.user_id) userIds.add(p.user_id);
    if (p.pm_po_id) userIds.add(p.pm_po_id);
    // Buscar perfis dos team members por email
  });

  let profilesMap: Record<string, any> = {};
  if (userIds.size > 0) {
    const { data: profiles } = await supabaseAdmin
      .from('profiles')
      .select('id, display_name, email, foto_perfil')
      .in('id', Array.from(userIds));
    
    (profiles || []).forEach((p: any) => {
      profilesMap[p.id] = p;
    });
  }

  // Buscar fotos dos team members por email
  const teamEmails = new Set<string>();
  (data || []).forEach((p: any) => {
    (p.project_team_members || []).forEach((m: any) => {
      if (m.email) teamEmails.add(m.email);
    });
  });

  let emailProfilesMap: Record<string, any> = {};
  if (teamEmails.size > 0) {
    const { data: emailProfiles } = await supabaseAdmin
      .from('profiles')
      .select('email, display_name, foto_perfil')
      .in('email', Array.from(teamEmails));
    
    (emailProfiles || []).forEach((p: any) => {
      if (p.email) emailProfilesMap[p.email] = p;
    });
  }

  // Enriquecer dados
  const enrichedData = (data || []).map((project: any) => ({
    ...project,
    owner_profile: profilesMap[project.user_id] || null,
    pm_po_profile: project.pm_po_id ? profilesMap[project.pm_po_id] || null : null,
    project_team_members: (project.project_team_members || []).map((m: any) => ({
      ...m,
      foto_perfil: emailProfilesMap[m.email]?.foto_perfil || null,
    })),
  }));

  return createSuccessResponse({
    data: enrichedData,
    pagination: {
      page,
      limit,
      total: count || 0,
      totalPages: Math.ceil((count || 0) / limit),
    },
  });
}

// ============= HANDLER: DELETAR_ADMIN =============

async function handleDeletarAdmin(context: RequestContext): Promise<Response> {
  const { supabaseAdmin, userId, body } = context;

  // Validar ID
  if (!body.id || !isValidUUID(body.id)) {
    return createErrorResponse('ID de projeto inválido', 400);
  }

  // Verificar se usuário é admin
  const { data: roles, error: rolesError } = await supabaseAdmin
    .from('user_roles')
    .select('role')
    .eq('user_id', userId);

  if (rolesError) {
    return createErrorResponse('Erro ao verificar permissões', 400);
  }

  const isAdmin = (roles || []).some((r: any) => r.role === 'admin');
  if (!isAdmin) {
    return createErrorResponse('Acesso negado: apenas administradores podem usar esta ação', 403);
  }

  // Deletar projeto usando supabaseAdmin (ignora RLS)
  const { error } = await supabaseAdmin
    .from('projects')
    .delete()
    .eq('id', body.id);

  if (error) {
    secureLog('projects-api: Erro ao deletar projeto (admin)', { errorCode: error.code });
    return createErrorResponse(error.message, 400);
  }

  secureLog('projects-api: Projeto deletado por admin', { projectId: body.id, adminUserId: userId });
  return createSuccessResponse({ message: 'Projeto excluído com sucesso pelo administrador' });
}

// ============= HANDLERS: ATUALIZAR DADOS RELACIONADOS =============

async function handleAtualizarObjetivos(context: RequestContext): Promise<Response> {
  const { supabaseUser, userId, body } = context;
  
  if (!body.projectId || !isValidUUID(body.projectId)) {
    return createErrorResponse('ID de projeto inválido', 400);
  }

  const objectives = body.objectives || [];

  try {
    // Deletar objetivos existentes
    await supabaseUser
      .from('project_objectives')
      .delete()
      .eq('project_id', body.projectId);

    // Inserir novos objetivos
    if (objectives.length > 0) {
      const { error } = await supabaseUser
        .from('project_objectives')
        .insert(objectives.map((objetivo: string) => ({
          project_id: body.projectId,
          objetivo,
        })));

      if (error) throw error;
    }

    secureLog('projects-api: Objetivos atualizados', { projectId: body.projectId, userId });
    return createSuccessResponse({ message: 'Objetivos atualizados com sucesso' });
  } catch (error: any) {
    secureLog('projects-api: Erro ao atualizar objetivos', { error: error.message });
    return createErrorResponse(error.message, 400);
  }
}

async function handleAtualizarPrioridades(context: RequestContext): Promise<Response> {
  const { supabaseUser, userId, body } = context;
  
  if (!body.projectId || !isValidUUID(body.projectId)) {
    return createErrorResponse('ID de projeto inválido', 400);
  }

  const priorities = body.priorities || [];

  try {
    // Deletar prioridades existentes
    await supabaseUser
      .from('project_priorities')
      .delete()
      .eq('project_id', body.projectId);

    // Inserir novas prioridades
    if (priorities.length > 0) {
      const { error } = await supabaseUser
        .from('project_priorities')
        .insert(priorities.map((prioridade: string) => ({
          project_id: body.projectId,
          prioridade,
        })));

      if (error) throw error;
    }

    secureLog('projects-api: Prioridades atualizadas', { projectId: body.projectId, userId });
    return createSuccessResponse({ message: 'Prioridades atualizadas com sucesso' });
  } catch (error: any) {
    secureLog('projects-api: Erro ao atualizar prioridades', { error: error.message });
    return createErrorResponse(error.message, 400);
  }
}

async function handleAtualizarEscopo(context: RequestContext): Promise<Response> {
  const { supabaseUser, userId, body } = context;
  
  if (!body.projectId || !isValidUUID(body.projectId)) {
    return createErrorResponse('ID de projeto inválido', 400);
  }

  const scopeAreas = body.scopeAreas || [];

  try {
    // Deletar áreas de escopo existentes
    await supabaseUser
      .from('project_scope_areas')
      .delete()
      .eq('project_id', body.projectId);

    // Inserir novas áreas de escopo
    if (scopeAreas.length > 0) {
      const { error } = await supabaseUser
        .from('project_scope_areas')
        .insert(scopeAreas.map((area: string) => ({
          project_id: body.projectId,
          area,
        })));

      if (error) throw error;
    }

    secureLog('projects-api: Escopo atualizado', { projectId: body.projectId, userId });
    return createSuccessResponse({ message: 'Áreas de escopo atualizadas com sucesso' });
  } catch (error: any) {
    secureLog('projects-api: Erro ao atualizar escopo', { error: error.message });
    return createErrorResponse(error.message, 400);
  }
}

async function handleAtualizarEquipe(context: RequestContext): Promise<Response> {
  const { supabaseUser, userId, body } = context;
  
  if (!body.projectId || !isValidUUID(body.projectId)) {
    return createErrorResponse('ID de projeto inválido', 400);
  }

  const teamMembers = body.teamMembers || [];

  try {
    // Deletar membros existentes
    await supabaseUser
      .from('project_team_members')
      .delete()
      .eq('project_id', body.projectId);

    // Inserir novos membros
    if (teamMembers.length > 0) {
      const { error } = await supabaseUser
        .from('project_team_members')
        .insert(teamMembers.map((member: any) => ({
          project_id: body.projectId,
          nome: member.nome,
          email: member.email,
          cargo: member.cargo || null,
          papel: member.papel || null,
        })));

      if (error) throw error;
    }

    secureLog('projects-api: Equipe atualizada', { projectId: body.projectId, userId });
    return createSuccessResponse({ message: 'Membros da equipe atualizados com sucesso' });
  } catch (error: any) {
    secureLog('projects-api: Erro ao atualizar equipe', { error: error.message });
    return createErrorResponse(error.message, 400);
  }
}

// ============= MIND MAPS HANDLERS =============

async function handleListMindMaps(context: RequestContext): Promise<Response> {
  const { supabaseUser, body } = context;
  
  if (!body.project_id || !isValidUUID(body.project_id)) {
    return createErrorResponse('ID de projeto inválido', 400);
  }

  const { data, error } = await supabaseUser
    .from('mind_maps')
    .select('*')
    .eq('project_id', body.project_id)
    .order('created_at', { ascending: false });

  if (error) {
    secureLog('projects-api: Erro ao listar mind maps', { errorCode: error.code });
    return createErrorResponse(error.message, 400);
  }

  return createSuccessResponse({ data });
}

async function handleReadMindMap(context: RequestContext): Promise<Response> {
  const { supabaseUser, body } = context;
  
  if (!body.id || !isValidUUID(body.id)) {
    return createErrorResponse('ID de mind map inválido', 400);
  }

  const { data, error } = await supabaseUser
    .from('mind_maps')
    .select('*')
    .eq('id', body.id)
    .single();

  if (error) {
    secureLog('projects-api: Erro ao ler mind map', { errorCode: error.code });
    return createErrorResponse(error.message, error.code === 'PGRST116' ? 404 : 400);
  }

  return createSuccessResponse({ data });
}

async function handleCreateMindMap(context: RequestContext): Promise<Response> {
  const { supabaseUser, userId, body } = context;
  
  const validation = validateRequiredFields(body, ['project_id', 'title']);
  if (!validation.valid) {
    return createErrorResponse(`Campos obrigatórios ausentes: ${validation.missing.join(', ')}`, 400);
  }

  const { data, error } = await supabaseUser
    .from('mind_maps')
    .insert({
      project_id: body.project_id,
      title: body.title,
      custom_prompt: body.custom_prompt || null,
      nodes: body.nodes || [],
      edges: body.edges || [],
    })
    .select()
    .single();

  if (error) {
    secureLog('projects-api: Erro ao criar mind map', { errorCode: error.code });
    return createErrorResponse(error.message, 400);
  }

  secureLog('projects-api: Mind map criado', { mindMapId: data.id, userId });
  return createSuccessResponse({ data });
}

async function handleUpdateMindMap(context: RequestContext): Promise<Response> {
  const { supabaseUser, userId, body } = context;
  
  if (!body.id || !isValidUUID(body.id)) {
    return createErrorResponse('ID de mind map inválido', 400);
  }

  const updateData: Record<string, any> = {};
  if (body.title !== undefined) updateData.title = body.title;
  if (body.custom_prompt !== undefined) updateData.custom_prompt = body.custom_prompt;
  if (body.nodes !== undefined) updateData.nodes = body.nodes;
  if (body.edges !== undefined) updateData.edges = body.edges;

  if (Object.keys(updateData).length === 0) {
    return createErrorResponse('Nenhum campo para atualizar', 400);
  }

  const { data, error } = await supabaseUser
    .from('mind_maps')
    .update(updateData)
    .eq('id', body.id)
    .select()
    .single();

  if (error) {
    secureLog('projects-api: Erro ao atualizar mind map', { errorCode: error.code });
    return createErrorResponse(error.message, 400);
  }

  secureLog('projects-api: Mind map atualizado', { mindMapId: body.id, userId });
  return createSuccessResponse({ data });
}

async function handleDeleteMindMap(context: RequestContext): Promise<Response> {
  const { supabaseUser, userId, body } = context;
  
  if (!body.id || !isValidUUID(body.id)) {
    return createErrorResponse('ID de mind map inválido', 400);
  }

  const { error } = await supabaseUser
    .from('mind_maps')
    .delete()
    .eq('id', body.id);

  if (error) {
    secureLog('projects-api: Erro ao deletar mind map', { errorCode: error.code });
    return createErrorResponse(error.message, 400);
  }

  secureLog('projects-api: Mind map deletado', { mindMapId: body.id, userId });
  return createSuccessResponse({ message: 'Mind map excluído com sucesso' });
}

// ============= HANDLER: SYNC SHAREPOINT =============

async function handleSyncSharepoint(context: RequestContext): Promise<Response> {
  const { supabaseUser, supabaseAdmin, userId, body } = context;

  if (!body.id || !isValidUUID(body.id)) {
    return createErrorResponse('ID de projeto inválido', 400);
  }

  // Buscar projeto com deliverables e tasks para montar toda a hierarquia
  const { data: project, error: projectError } = await supabaseUser
    .from('projects')
    .select(`
      id, nome, cliente, descricao, status, tipo_projeto, created_at,
      sharepoint_folder_id, sharepoint_drive_id, sharepoint_setup_folder_id,
      sharepoint_client_folder_id, sharepoint_year_folder_id, sharepoint_structure_version,
      project_objectives(objetivo),
      project_priorities(prioridade),
      project_team_members(nome, email, cargo, papel),
      project_deliverables(id, name, sharepoint_folder_id, project_tasks(id, name, sharepoint_folder_id, status))
    `)
    .eq('id', body.id)
    .single();

  if (projectError || !project) {
    return createErrorResponse('Projeto não encontrado', 404);
  }

  const deliverables = (project as any).project_deliverables || [];
  const allFoldersExist = project.sharepoint_folder_id && project.sharepoint_drive_id && project.sharepoint_setup_folder_id;

  // Verificar se TODAS as pastas de deliverables e tasks já existem
  let allSubfoldersExist = true;
  if (allFoldersExist) {
    for (const del of deliverables) {
      if (!del.sharepoint_folder_id) { allSubfoldersExist = false; break; }
      for (const task of (del.project_tasks || [])) {
        if (!task.sharepoint_folder_id) { allSubfoldersExist = false; break; }
      }
      if (!allSubfoldersExist) break;
    }
  }

  // Se tudo já está sincronizado, retornar sem fazer nada
  if (allFoldersExist && allSubfoldersExist) {
    secureLog('projects-api: SharePoint já sincronizado (completo)', { projectId: project.id });
    return createSuccessResponse({
      message: 'SharePoint already synced',
      alreadySynced: true,
      driveId: project.sharepoint_drive_id,
      folderId: project.sharepoint_folder_id,
      setupFolderId: project.sharepoint_setup_folder_id,
      structureVersion: (project as any).sharepoint_structure_version || 'legacy',
    });
  }

  // Determina qual estrutura usar:
  // - Projetos legacy mantêm "20. Brain/[Projeto - Cliente]"
  // - Demais (v2 ou novos) usam "03. Projects/[Cliente]/[Ano]/[Projeto]"
  const structureVersion: 'legacy' | 'v2' =
    ((project as any).sharepoint_structure_version === 'legacy') ? 'legacy' : 'v2';

  // Criar/garantir estrutura de pastas no SharePoint
  try {
    let driveId = project.sharepoint_drive_id;
    let projectFolderId = project.sharepoint_folder_id;
    let setupFolderId = project.sharepoint_setup_folder_id;
    let clientFolderId = (project as any).sharepoint_client_folder_id;
    let yearFolderId = (project as any).sharepoint_year_folder_id;

    // 1. Criar pasta raiz do projeto + setup (se ainda não existem)
    if (!driveId || !projectFolderId || !setupFolderId) {
      const createdYear = (project as any).created_at
        ? new Date((project as any).created_at).getUTCFullYear()
        : new Date().getUTCFullYear();

      const spResult = await ensureProjectFolder({
        projectName: project.nome,
        clientName: project.cliente || undefined,
        structureVersion,
        year: createdYear,
      });

      driveId = spResult.driveId;
      projectFolderId = spResult.projectFolderId;
      setupFolderId = spResult.setupFolderId;
      clientFolderId = spResult.clientFolderId;
      yearFolderId = spResult.yearFolderId;

      await supabaseAdmin
        .from('projects')
        .update({
          sharepoint_folder_id: projectFolderId,
          sharepoint_drive_id: driveId,
          sharepoint_setup_folder_id: setupFolderId,
          sharepoint_client_folder_id: clientFolderId,
          sharepoint_year_folder_id: yearFolderId,
          sharepoint_structure_version: structureVersion,
        })
        .eq('id', project.id);

      secureLog('projects-api: Pasta raiz criada no SharePoint', {
        projectId: project.id,
        structureVersion,
      });
    }

    // 2. Criar pastas de deliverables e tasks
    for (const del of deliverables) {
      try {
        const delFolders = await ensureDeliverableTaskFolder(driveId, projectFolderId, del.name);

        // Salvar folder ID do deliverable se novo
        if (!del.sharepoint_folder_id && delFolders.deliverableFolderId) {
          await supabaseAdmin
            .from('project_deliverables')
            .update({ sharepoint_folder_id: delFolders.deliverableFolderId })
            .eq('id', del.id);
        }

        const deliverableFolderId = delFolders.deliverableFolderId;

        // Criar pastas de tasks dentro do deliverable
        for (const task of (del.project_tasks || [])) {
          if (task.sharepoint_folder_id) continue; // já tem pasta
          try {
            const taskFolders = await ensureDeliverableTaskFolder(driveId, projectFolderId, del.name, task.name);
            if (taskFolders.taskFolderId) {
              await supabaseAdmin
                .from('project_tasks')
                .update({ sharepoint_folder_id: taskFolders.taskFolderId })
                .eq('id', task.id);
            }
          } catch (taskErr) {
            secureLog('projects-api: Erro ao criar pasta de task (continuando)', {
              taskName: task.name,
              error: (taskErr as Error).message,
            });
          }
        }
      } catch (delErr) {
        secureLog('projects-api: Erro ao criar pasta de deliverable (continuando)', {
          deliverableName: del.name,
          error: (delErr as Error).message,
        });
      }
    }

    // 3. Gerar e enviar a "Ficha do Projeto" ao SharePoint
    try {
      const sheetContent = generateProjectSheetContent({
        nome: project.nome,
        cliente: project.cliente,
        descricao: (project as any).descricao,
        status: project.status,
        tipo_projeto: (project as any).tipo_projeto,
        deliverables: deliverables.map((d: any) => ({
          name: d.name,
          tasks: (d.project_tasks || []).map((t: any) => ({ name: t.name, status: t.status })),
        })),
        team_members: (project as any).project_team_members || [],
        objectives: (project as any).project_objectives || [],
        priorities: (project as any).project_priorities || [],
      });

      const encoder = new TextEncoder();
      const contentBytes = encoder.encode(sheetContent);
      const accessToken = await getSharePointAccessToken();
      await uploadFileToSharePoint(accessToken, driveId, 'Ficha do Projeto.txt', contentBytes, projectFolderId);
      secureLog('projects-api: Ficha do Projeto gerada', { projectId: project.id });
    } catch (sheetErr) {
      secureLog('projects-api: Erro ao gerar Ficha do Projeto (não-crítico)', {
        error: (sheetErr as Error).message,
      });
    }

    return createSuccessResponse({
      message: 'SharePoint synced successfully',
      alreadySynced: false,
      driveId,
      folderId: projectFolderId,
      setupFolderId,
      clientFolderId,
      yearFolderId,
      structureVersion,
    });
  } catch (spError) {
    secureLog('projects-api: Erro ao sincronizar SharePoint', {
      projectId: project.id,
      error: (spError as Error).message,
    });
    // Retornar 200 com flag de erro — SharePoint sync é não-crítico
    return createSuccessResponse({
      message: 'SharePoint sync failed (non-critical)',
      syncError: true,
      errorDetail: (spError as Error).message,
    });
  }
}

// ============= HANDLER: MANAGE TASK FOLDER =============

/**
 * Cria ou deleta a pasta de uma task no SharePoint.
 * Ação: manage_task_folder
 * Body: { project_id, task_id, action: 'create' | 'delete', deliverable_name, task_name }
 */
async function handleManageTaskFolder(context: RequestContext): Promise<Response> {
  const { supabaseUser, supabaseAdmin, body } = context;

  if (!body.project_id || !isValidUUID(body.project_id)) {
    return createErrorResponse('ID de projeto inválido', 400);
  }

  // Buscar projeto
  const { data: project, error: projErr } = await supabaseUser
    .from('projects')
    .select('id, nome, cliente, sharepoint_folder_id, sharepoint_drive_id')
    .eq('id', body.project_id)
    .single();

  if (projErr || !project) {
    return createErrorResponse('Projeto não encontrado', 404);
  }

  if (!project.sharepoint_folder_id || !project.sharepoint_drive_id) {
    // Projeto não tem pasta no SharePoint, ignorar silenciosamente
    return createSuccessResponse({ message: 'SharePoint not configured for this project', skipped: true });
  }

  const driveId = project.sharepoint_drive_id;
  const projectFolderId = project.sharepoint_folder_id;

  if (body.action === 'create') {
    // Criar pasta para a task
    if (!body.deliverable_name || !body.task_name) {
      return createErrorResponse('deliverable_name e task_name são obrigatórios para criar pasta', 400);
    }

    try {
      const folders = await ensureDeliverableTaskFolder(
        driveId,
        projectFolderId,
        body.deliverable_name,
        body.task_name
      );

      // Salvar folder IDs se task_id e deliverable_id fornecidos
      if (body.task_id) {
        await supabaseAdmin
          .from('project_tasks')
          .update({ sharepoint_folder_id: folders.taskFolderId })
          .eq('id', body.task_id);
      }
      if (body.deliverable_id) {
        await supabaseAdmin
          .from('project_deliverables')
          .update({ sharepoint_folder_id: folders.deliverableFolderId })
          .eq('id', body.deliverable_id);
      }

      secureLog('projects-api: Task folder created', {
        projectId: body.project_id,
        deliverable: body.deliverable_name,
        task: body.task_name,
      });

      return createSuccessResponse({
        message: 'Task folder created',
        deliverableFolderId: folders.deliverableFolderId,
        taskFolderId: folders.taskFolderId,
      });
    } catch (err) {
      secureLog('projects-api: Erro ao criar pasta de task', { error: (err as Error).message });
      return createErrorResponse(`Erro ao criar pasta: ${(err as Error).message}`, 500);
    }
  } else if (body.action === 'delete') {
    // Deletar pasta da task
    // Tentar buscar o folder_id da task
    let folderId = body.folder_id;

    if (!folderId && body.task_id) {
      const { data: taskData } = await supabaseAdmin
        .from('project_tasks')
        .select('sharepoint_folder_id')
        .eq('id', body.task_id)
        .single();
      folderId = taskData?.sharepoint_folder_id;
    }

    if (!folderId) {
      return createSuccessResponse({ message: 'No SharePoint folder to delete', skipped: true });
    }

    try {
      await deleteSharePointFolder(driveId, folderId);
      secureLog('projects-api: Task folder deleted', { folderId });
      return createSuccessResponse({ message: 'Task folder deleted' });
    } catch (err) {
      secureLog('projects-api: Erro ao deletar pasta de task', { error: (err as Error).message });
      return createErrorResponse(`Erro ao deletar pasta: ${(err as Error).message}`, 500);
    }
  }

  return createErrorResponse('action deve ser "create" ou "delete"', 400);
}

// ============= HANDLER: REGENERATE PROJECT SHEET =============

/**
 * Regenera a "Ficha do Projeto.txt" no SharePoint com dados atualizados.
 * Ação: regenerate_project_sheet
 * Body: { id (project_id) }
 */
async function handleRegenerateProjectSheet(context: RequestContext): Promise<Response> {
  const { supabaseUser, body } = context;

  if (!body.id || !isValidUUID(body.id)) {
    return createErrorResponse('ID de projeto inválido', 400);
  }

  // Buscar projeto com dados completos
  const { data: project, error: projErr } = await supabaseUser
    .from('projects')
    .select(`
      id, nome, cliente, descricao, status, tipo_projeto,
      sharepoint_folder_id, sharepoint_drive_id,
      project_objectives(objetivo),
      project_priorities(prioridade),
      project_team_members(nome, email, cargo, papel),
      project_deliverables(id, name, project_tasks(name, status))
    `)
    .eq('id', body.id)
    .single();

  if (projErr || !project) {
    return createErrorResponse('Projeto não encontrado', 404);
  }

  if (!project.sharepoint_folder_id || !project.sharepoint_drive_id) {
    return createSuccessResponse({ message: 'SharePoint not configured', skipped: true });
  }

  try {
    const content = generateProjectSheetContent({
      nome: project.nome,
      cliente: project.cliente,
      descricao: project.descricao,
      status: project.status,
      tipo_projeto: project.tipo_projeto,
      deliverables: (project.project_deliverables || []).map((d: any) => ({
        name: d.name,
        tasks: (d.project_tasks || []).map((t: any) => ({ name: t.name, status: t.status })),
      })),
      team_members: project.project_team_members || [],
      objectives: project.project_objectives || [],
      priorities: project.project_priorities || [],
    });

    const encoder = new TextEncoder();
    const contentBytes = encoder.encode(content);

    const accessToken = await getSharePointAccessToken();
    await uploadFileToSharePoint(
      accessToken,
      project.sharepoint_drive_id,
      'Ficha do Projeto.txt',
      contentBytes,
      project.sharepoint_folder_id
    );

    secureLog('projects-api: Ficha do Projeto regenerada', { projectId: body.id });
    return createSuccessResponse({ message: 'Project sheet regenerated' });
  } catch (err) {
    secureLog('projects-api: Erro ao regenerar ficha', { error: (err as Error).message });
    return createErrorResponse(`Erro ao regenerar ficha: ${(err as Error).message}`, 500);
  }
}

// ============= CRIAR HANDLER =============

const handler = createEntityHandler({
  entityName: 'projects-api',
  handlers: {
    criar: handleCriar,
    ler: handleLer,
    atualizar: handleAtualizar,
    deletar: handleDeletar,
    deletar_admin: handleDeletarAdmin,
    listar: handleListar,
    listar_admin: handleListarAdmin,
    // Atualizar dados relacionados
    atualizar_objetivos: handleAtualizarObjetivos,
    atualizar_prioridades: handleAtualizarPrioridades,
    atualizar_escopo: handleAtualizarEscopo,
    atualizar_equipe: handleAtualizarEquipe,
    // SharePoint
    sync_sharepoint: handleSyncSharepoint,
    manage_task_folder: handleManageTaskFolder,
    regenerate_project_sheet: handleRegenerateProjectSheet,
    // Mind maps
    list_mind_maps: handleListMindMaps,
    read_mind_map: handleReadMindMap,
    create_mind_map: handleCreateMindMap,
    update_mind_map: handleUpdateMindMap,
    delete_mind_map: handleDeleteMindMap,
  },
});

Deno.serve(handler);
