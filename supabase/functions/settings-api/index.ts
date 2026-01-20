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

type EntityType = 'clients' | 'sectors' | 'project_types';

// ============= HANDLERS CRUD =============

/**
 * Lista entidades de configuração
 */
async function listarSettings(context: RequestContext): Promise<Response> {
  const { supabaseUser, body } = context;
  
  const entity: EntityType = body.entity || 'clients';
  
  if (!['clients', 'sectors', 'project_types'].includes(entity)) {
    return createErrorResponse('Entidade inválida. Use: clients, sectors, project_types', 400);
  }
  
  const { data, error } = await supabaseUser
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
  const { supabaseUser, body } = context;
  
  if (!body.id || !isValidUUID(body.id)) {
    return createErrorResponse('ID inválido', 400);
  }
  
  const entity: EntityType = body.entity || 'clients';
  
  if (!['clients', 'sectors', 'project_types'].includes(entity)) {
    return createErrorResponse('Entidade inválida', 400);
  }
  
  const { data, error } = await supabaseUser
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
  const { supabaseUser, body } = context;
  
  const validation = validateRequiredFields(body, ['entity', 'name']);
  if (!validation.valid) {
    return createErrorResponse(`Campos obrigatórios faltando: ${validation.missing.join(', ')}`, 400);
  }
  
  const entity: EntityType = body.entity;
  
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
  
  const { data, error } = await supabaseUser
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
  const { supabaseUser, body } = context;
  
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
  
  const { data, error } = await supabaseUser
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
  const { supabaseUser, body } = context;
  
  if (!body.id || !isValidUUID(body.id)) {
    return createErrorResponse('ID inválido', 400);
  }
  
  const entity: EntityType = body.entity || 'clients';
  
  if (!['clients', 'sectors', 'project_types'].includes(entity)) {
    return createErrorResponse('Entidade inválida', 400);
  }
  
  // Verificar se é um item default
  const { data: existingItem } = await supabaseUser
    .from(entity)
    .select('is_default')
    .eq('id', body.id)
    .single();
  
  if (existingItem?.is_default) {
    return createErrorResponse('Não é possível deletar itens padrão do sistema', 403);
  }
  
  const { error } = await supabaseUser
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

// ============= HANDLER PRINCIPAL =============

const handler = createEntityHandler({
  entityName: 'settings-api',
  handlers: {
    listar: listarSettings,
    ler: lerSetting,
    criar: criarSetting,
    atualizar: atualizarSetting,
    deletar: deletarSetting,
  },
});

Deno.serve(handler);
