/**
 * STAGES-API - Edge Function para gerenciamento de Stages/Etapas
 * 
 * Segue o padrão de Função Única por Entidade:
 * - Todas as operações CRUD via 'action' no body
 * - Validação de tokens opacos e CSRF
 * - Rate limiting por usuário
 * - RLS via cliente autenticado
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

// ============= HANDLERS CRUD =============

/**
 * Lista todas as stages (templates)
 */
async function listarStages(context: RequestContext): Promise<Response> {
  const { supabaseUser, body } = context;
  
  let query = supabaseUser
    .from('stages')
    .select(`
      *,
      category:stage_categories(id, name, color, icon),
      agent:agents(id, name, icon, color)
    `)
    .order('order_index', { ascending: true });
  
  // Filtro por categoria se fornecido
  if (body.category_id) {
    query = query.eq('category_id', body.category_id);
  }
  
  // Filtro por status se fornecido
  if (body.status) {
    query = query.eq('status', body.status);
  }
  
  const { data, error } = await query;
  
  if (error) {
    secureLog('stages-api: Erro ao listar stages', { error: error.message });
    return createErrorResponse('Erro ao listar stages', 500);
  }
  
  return createSuccessResponse({ stages: data });
}

/**
 * Lê uma stage específica
 */
async function lerStage(context: RequestContext): Promise<Response> {
  const { supabaseUser, body } = context;
  
  if (!body.id || !isValidUUID(body.id)) {
    return createErrorResponse('ID da stage inválido', 400);
  }
  
  const { data, error } = await supabaseUser
    .from('stages')
    .select(`
      *,
      category:stage_categories(id, name, color, icon),
      agent:agents(id, name, icon, color)
    `)
    .eq('id', body.id)
    .single();
  
  if (error) {
    secureLog('stages-api: Erro ao ler stage', { error: error.message });
    return createErrorResponse('Stage não encontrada', 404);
  }
  
  return createSuccessResponse({ stage: data });
}

/**
 * Cria uma nova stage
 */
async function criarStage(context: RequestContext): Promise<Response> {
  const { supabaseUser, body } = context;
  
  const validation = validateRequiredFields(body, ['name']);
  if (!validation.valid) {
    return createErrorResponse(`Campos obrigatórios faltando: ${validation.missing.join(', ')}`, 400);
  }
  
  const stageData: Record<string, any> = {
    name: body.name,
    description: body.description || null,
    category_id: body.category_id || null,
    agent_id: body.agent_id || null,
    order_index: body.order_index || 0,
    status: body.status || 'active',
    estimated_duration: body.estimated_duration || null,
    deliverables: body.deliverables || [],
    required_agents: body.required_agents || [],
  };
  
  const { data, error } = await supabaseUser
    .from('stages')
    .insert(stageData)
    .select(`
      *,
      category:stage_categories(id, name, color, icon),
      agent:agents(id, name, icon, color)
    `)
    .single();
  
  if (error) {
    secureLog('stages-api: Erro ao criar stage', { error: error.message });
    return createErrorResponse('Erro ao criar stage', 500);
  }
  
  secureLog('stages-api: Stage criada com sucesso', { stageId: data.id });
  return createSuccessResponse({ stage: data }, 201);
}

/**
 * Atualiza uma stage existente
 */
async function atualizarStage(context: RequestContext): Promise<Response> {
  const { supabaseUser, body } = context;
  
  if (!body.id || !isValidUUID(body.id)) {
    return createErrorResponse('ID da stage inválido', 400);
  }
  
  const updateData: Record<string, any> = {
    updated_at: new Date().toISOString(),
  };
  
  // Adiciona apenas campos fornecidos
  if (body.name !== undefined) updateData.name = body.name;
  if (body.description !== undefined) updateData.description = body.description;
  if (body.category_id !== undefined) updateData.category_id = body.category_id;
  if (body.agent_id !== undefined) updateData.agent_id = body.agent_id;
  if (body.order_index !== undefined) updateData.order_index = body.order_index;
  if (body.status !== undefined) updateData.status = body.status;
  if (body.estimated_duration !== undefined) updateData.estimated_duration = body.estimated_duration;
  if (body.deliverables !== undefined) updateData.deliverables = body.deliverables;
  if (body.required_agents !== undefined) updateData.required_agents = body.required_agents;
  
  const { data, error } = await supabaseUser
    .from('stages')
    .update(updateData)
    .eq('id', body.id)
    .select(`
      *,
      category:stage_categories(id, name, color, icon),
      agent:agents(id, name, icon, color)
    `)
    .single();
  
  if (error) {
    secureLog('stages-api: Erro ao atualizar stage', { error: error.message });
    return createErrorResponse('Erro ao atualizar stage', 500);
  }
  
  return createSuccessResponse({ stage: data });
}

/**
 * Deleta uma stage
 */
async function deletarStage(context: RequestContext): Promise<Response> {
  const { supabaseUser, body } = context;
  
  if (!body.id || !isValidUUID(body.id)) {
    return createErrorResponse('ID da stage inválido', 400);
  }
  
  const { error } = await supabaseUser
    .from('stages')
    .delete()
    .eq('id', body.id);
  
  if (error) {
    secureLog('stages-api: Erro ao deletar stage', { error: error.message });
    return createErrorResponse('Erro ao deletar stage', 500);
  }
  
  secureLog('stages-api: Stage deletada', { stageId: body.id });
  return createSuccessResponse({ message: 'Stage deletada com sucesso' });
}

/**
 * Lista todas as categorias de stages
 * Handler customizado para a página de Knowledge Management
 */
async function listarCategorias(context: RequestContext): Promise<Response> {
  const { supabaseUser } = context;
  
  const { data, error } = await supabaseUser
    .from('stage_categories')
    .select('id, name, description, color, icon')
    .order('name', { ascending: true });
  
  if (error) {
    secureLog('stages-api: Erro ao listar categorias', { error: error.message });
    return createErrorResponse('Erro ao listar categorias', 500);
  }
  
  return createSuccessResponse({ data });
}

// ============= HANDLER PRINCIPAL =============

const handler = createEntityHandler({
  entityName: 'stages-api',
  handlers: {
    listar: listarStages,
    ler: lerStage,
    criar: criarStage,
    atualizar: atualizarStage,
    deletar: deletarStage,
    listar_categorias: listarCategorias,
  },
});

Deno.serve(handler);
