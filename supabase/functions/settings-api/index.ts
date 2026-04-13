/**
 * SETTINGS-API - Edge Function para gerenciamento de configurações do sistema
 * 
 * Gerencia:
 * - clients: Clientes
 * - sectors: Setores
 * - project_types: Tipos de projeto
 * 
 * Segue o padrão de Função Única por Entidade (consolidado para settings).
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

// ============= TIPOS =============

type EntityType = 'clients' | 'sectors' | 'project_types' | 'auth_logs';

// ============= HANDLERS CRUD =============

/**
 * Lista entidades de configuração
 */
async function listarSettings(context: RequestContext): Promise<Response> {
  const { supabaseAdmin, body } = context;
  
  const entity: EntityType = body.entity || 'clients';
  
  if (!['clients', 'sectors', 'project_types', 'auth_logs'].includes(entity)) {
    return createErrorResponse('Entidade inválida. Use: clients, sectors, project_types, auth_logs', 400);
  }
  
  // Para auth_logs, tratamento especial com filtros
  if (entity === 'auth_logs') {
    let query = supabaseAdmin
      .from('auth_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(body.limit || 500);
    
    if (body.email) {
      query = query.ilike('email', `%${body.email}%`);
    }
    if (body.event_type && body.event_type !== 'all') {
      query = query.eq('event_type', body.event_type);
    }
    if (body.start_date) {
      query = query.gte('created_at', body.start_date);
    }
    if (body.end_date) {
      query = query.lte('created_at', body.end_date);
    }
    
    const { data, error } = await query;
    
    if (error) {
      secureLog('settings-api: Erro ao listar auth_logs', { error: error.message });
      return createErrorResponse('Erro ao listar auth_logs', 500);
    }
    
    return createSuccessResponse({ auth_logs: data });
  }
  
  // Use supabaseAdmin for global entities (clients, sectors, project_types)
  // These don't require user-specific RLS, they are system-wide configuration
  const { data, error } = await supabaseAdmin
    .from(entity)
    .select('*')
    .order('is_default', { ascending: false })
    .order('name', { ascending: true });
  
  if (error) {
    secureLog(`settings-api: Erro ao listar ${entity}`, { error: error.message });
    return createErrorResponse(`Erro ao listar ${entity}`, 500);
  }
  
  return createSuccessResponse({ [entity]: data });
}

/**
 * Lê uma entidade específica
 */
async function lerSetting(context: RequestContext): Promise<Response> {
  const { supabaseAdmin, body } = context;
  
  if (!body.id || !isValidUUID(body.id)) {
    return createErrorResponse('ID inválido', 400);
  }
  
  const entity: EntityType = body.entity || 'clients';
  
  if (!['clients', 'sectors', 'project_types', 'auth_logs'].includes(entity)) {
    return createErrorResponse('Entidade inválida', 400);
  }
  
  // Use supabaseAdmin for global entities
  const { data, error } = await supabaseAdmin
    .from(entity)
    .select('*')
    .eq('id', body.id)
    .single();
  
  if (error) {
    secureLog(`settings-api: Erro ao ler ${entity}`, { error: error.message });
    return createErrorResponse(`${entity} não encontrado`, 404);
  }
  
  return createSuccessResponse({ item: data });
}

/**
 * Cria uma nova entidade de configuração
 */
async function criarSetting(context: RequestContext): Promise<Response> {
  const { supabaseAdmin, body, userId } = context;
  
  const entity: EntityType = body.entity;
  
  // Para auth_logs, tratamento especial
  if (entity === 'auth_logs') {
    const validation = validateRequiredFields(body, ['email', 'event_type']);
    if (!validation.valid) {
      return createErrorResponse(`Campos obrigatórios faltando: ${validation.missing.join(', ')}`, 400);
    }
    
    const insertData = {
      user_id: body.user_id || userId,
      email: body.email,
      event_type: body.event_type,
      user_agent: body.user_agent || null,
      ip_address: body.ip_address || null,
    };
    
    const { data, error } = await supabaseAdmin
      .from('auth_logs')
      .insert(insertData)
      .select()
      .single();
    
    if (error) {
      secureLog('settings-api: Erro ao criar auth_log', { error: error.message });
      return createErrorResponse('Erro ao criar auth_log', 500);
    }
    
    return createSuccessResponse({ item: data }, 201);
  }
  
  const validation = validateRequiredFields(body, ['entity', 'name']);
  if (!validation.valid) {
    return createErrorResponse(`Campos obrigatórios faltando: ${validation.missing.join(', ')}`, 400);
  }
  
  if (!['clients', 'sectors', 'project_types'].includes(entity)) {
    return createErrorResponse('Entidade inválida', 400);
  }
  
  const insertData: Record<string, any> = {
    name: body.name.trim(),
    is_default: false,
  };
  
  // Adiciona description se for sector ou project_type
  if (entity !== 'clients' && body.description) {
    insertData.description = body.description.trim();
  }
  
  // Use supabaseAdmin for global entities
  const { data, error } = await supabaseAdmin
    .from(entity)
    .insert(insertData)
    .select()
    .single();
  
  if (error) {
    secureLog(`settings-api: Erro ao criar ${entity}`, { error: error.message });
    return createErrorResponse(`Erro ao criar ${entity}`, 500);
  }
  
  secureLog(`settings-api: ${entity} criado`, { id: data.id });
  return createSuccessResponse({ item: data }, 201);
}

/**
 * Atualiza uma entidade existente
 */
async function atualizarSetting(context: RequestContext): Promise<Response> {
  const { supabaseAdmin, body } = context;
  
  if (!body.id || !isValidUUID(body.id)) {
    return createErrorResponse('ID inválido', 400);
  }
  
  const entity: EntityType = body.entity || 'clients';
  
  if (!['clients', 'sectors', 'project_types'].includes(entity)) {
    return createErrorResponse('Entidade inválida', 400);
  }
  
  const updateData: Record<string, any> = {
    updated_at: new Date().toISOString(),
  };
  
  if (body.name !== undefined) updateData.name = body.name.trim();
  
  // Adiciona description se for sector ou project_type
  if (entity !== 'clients' && body.description !== undefined) {
    updateData.description = body.description?.trim() || null;
  }
  
  // Use supabaseAdmin for global entities
  const { data, error } = await supabaseAdmin
    .from(entity)
    .update(updateData)
    .eq('id', body.id)
    .select()
    .single();
  
  if (error) {
    secureLog(`settings-api: Erro ao atualizar ${entity}`, { error: error.message });
    return createErrorResponse(`Erro ao atualizar ${entity}`, 500);
  }
  
  return createSuccessResponse({ item: data });
}

/**
 * Deleta uma entidade
 */
async function deletarSetting(context: RequestContext): Promise<Response> {
  const { supabaseAdmin, body } = context;
  
  if (!body.id || !isValidUUID(body.id)) {
    return createErrorResponse('ID inválido', 400);
  }
  
  const entity: EntityType = body.entity || 'clients';
  
  if (!['clients', 'sectors', 'project_types'].includes(entity)) {
    return createErrorResponse('Entidade inválida', 400);
  }
  
  // Verificar se é um item default - use supabaseAdmin
  const { data: existingItem } = await supabaseAdmin
    .from(entity)
    .select('is_default')
    .eq('id', body.id)
    .single();
  
  if (existingItem?.is_default) {
    return createErrorResponse('Não é possível deletar itens padrão do sistema', 403);
  }
  
  // Use supabaseAdmin for global entities
  const { error } = await supabaseAdmin
    .from(entity)
    .delete()
    .eq('id', body.id);
  
  if (error) {
    secureLog(`settings-api: Erro ao deletar ${entity}`, { error: error.message });
    return createErrorResponse(`Erro ao deletar ${entity}`, 500);
  }
  
  secureLog(`settings-api: ${entity} deletado`, { id: body.id });
  return createSuccessResponse({ message: `${entity} deletado com sucesso` });
}

/**
 * Retorna estatísticas para o dashboard
 */
async function getDashboardStats(context: RequestContext): Promise<Response> {
  const { supabaseAdmin } = context;
  
  try {
    // Execute all counts in parallel using supabaseAdmin for global stats
    const [usersResult, agentsResult, projectsResult, activeAgentsResult, recentProjectsResult, recentUsersResult] = await Promise.all([
      supabaseAdmin.from('profiles').select('id', { count: 'exact', head: true }),
      supabaseAdmin.from('agents').select('id', { count: 'exact', head: true }),
      supabaseAdmin.from('projects').select('id', { count: 'exact', head: true }),
      supabaseAdmin.from('agents').select('id').eq('status', 'available'),
      supabaseAdmin.from('projects').select('id, nome, created_at').order('created_at', { ascending: false }).limit(5),
      supabaseAdmin.from('profiles').select('id, email, created_at').order('created_at', { ascending: false }).limit(5),
    ]);
    
    const stats = {
      totalUsers: usersResult.count || 0,
      activeAgents: activeAgentsResult.data?.length || 0,
      totalProjects: projectsResult.count || 0,
      pendingRequests: 0,
    };
    
    // Format recent activities
    const activities: Array<{id: string; action: string; user: string; timestamp: string}> = [];
    
    if (recentProjectsResult.data) {
      recentProjectsResult.data.forEach((project: any) => {
        activities.push({
          id: project.id,
          action: `New project "${project.nome}" created`,
          user: 'System',
          timestamp: project.created_at,
        });
      });
    }
    
    if (recentUsersResult.data) {
      recentUsersResult.data.forEach((user: any) => {
        activities.push({
          id: user.id,
          action: 'User registered',
          user: user.email || 'Unknown',
          timestamp: user.created_at,
        });
      });
    }
    
    // Sort by timestamp
    activities.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
    
    return createSuccessResponse({ 
      stats, 
      activities: activities.slice(0, 5),
    });
  } catch (error: any) {
    secureLog('settings-api: Erro ao buscar dashboard stats', { error: error.message });
    return createErrorResponse('Erro ao buscar estatísticas', 500);
  }
}

/**
 * Salva o prompt do chat na tabela system_settings
 */
async function salvarPrompt(context: RequestContext): Promise<Response> {
  const { supabaseAdmin, body } = context;
  
  const promptValue = body.prompt_value ?? '';
  
  const { error } = await supabaseAdmin
    .from('system_settings')
    .upsert({ key: 'chat_system_prompt', value: promptValue }, { onConflict: 'key' });
  
  if (error) {
    secureLog('settings-api: Erro ao salvar prompt', { error: error.message });
    return createErrorResponse('Erro ao salvar prompt do chat', 500);
  }
  
  return createSuccessResponse({ message: 'Prompt salvo com sucesso' });
}

// ============= HANDLER PRINCIPAL =============

const handler = createEntityHandler({
  entityName: 'settings-api',
  handlers: {
    listar: listarSettings,
    ler: lerSetting,
    criar: criarSetting,
    atualizar: atualizarSetting,
    deletar: deletarSetting,
    dashboard_stats: getDashboardStats,
    salvar_prompt: salvarPrompt,
  },
});

Deno.serve(handler);
