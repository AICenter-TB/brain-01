/**
 * Secure Client - Cliente seguro para arquitetura Keyless
 * 
 * Este módulo fornece um cliente que NÃO expõe as chaves do Supabase
 * no frontend. Todas as operações são feitas através do proxy central.
 * 
 * Uso:
 * - Use secureClient para operações que requerem autenticação
 * - O cliente gerencia automaticamente os tokens opacos e CSRF
 * - RLS é aplicado no backend através do JWT real
 */

import { supabase } from '@/integrations/supabase/client';

// URL base das Edge Functions
export const SUPABASE_FUNCTIONS_URL = 'https://dmlbkuaohfxhresubrgo.supabase.co/functions/v1';

// Tipos
type ProxyOperation = 'select' | 'insert' | 'update' | 'delete' | 'rpc';
type FilterOperator = 'eq' | 'neq' | 'gt' | 'gte' | 'lt' | 'lte' | 'like' | 'ilike' | 'in' | 'is' | 'not_is' | 'not_eq';

interface ProxyFilter {
  column: string;
  operator: FilterOperator;
  value: any;
}

interface ProxyOrder {
  column: string;
  ascending?: boolean;
}

interface ProxyRequest {
  operation: ProxyOperation;
  table: string;
  select?: string;
  filters?: ProxyFilter[];
  order?: ProxyOrder;
  limit?: number;
  offset?: number;
  single?: boolean;
  maybeSingle?: boolean;
  data?: Record<string, any> | Array<Record<string, any>>;
  functionName?: string;
  functionParams?: Record<string, any>;
}

interface AuthTokens {
  opaqueToken: string;
  csrfToken: string;
}

// Storage keys
const OPAQUE_TOKEN_KEY = 'brainLink_opaque_token';
const CSRF_TOKEN_KEY = 'brainLink_csrf_token';

/**
 * Gerenciador de tokens de autenticação
 */
export class TokenManager {
  static getTokens(): AuthTokens | null {
    const opaqueToken = localStorage.getItem(OPAQUE_TOKEN_KEY);
    const csrfToken = localStorage.getItem(CSRF_TOKEN_KEY);
    
    if (!opaqueToken || !csrfToken) {
      return null;
    }
    
    return { opaqueToken, csrfToken };
  }
  
  static setTokens(opaqueToken: string, csrfToken: string): void {
    localStorage.setItem(OPAQUE_TOKEN_KEY, opaqueToken);
    localStorage.setItem(CSRF_TOKEN_KEY, csrfToken);
  }
  
  static clearTokens(): void {
    localStorage.removeItem(OPAQUE_TOKEN_KEY);
    localStorage.removeItem(CSRF_TOKEN_KEY);
  }
  
  static hasTokens(): boolean {
    return !!localStorage.getItem(OPAQUE_TOKEN_KEY) && !!localStorage.getItem(CSRF_TOKEN_KEY);
  }
}

/**
 * Cliente de autenticação seguro
 */
export const secureAuth = {
  /**
   * Login com email e senha
   * Retorna tokens opacos (não o JWT real)
   * 
   * ARQUITETURA HÍBRIDA: Além do token opaco, também mantemos uma sessão
   * Supabase nativa para permitir queries diretas com RLS em tabelas públicas
   * (como profiles search). O token opaco é usado para operações sensíveis via proxy.
   */
  async signIn(email: string, password: string): Promise<{ success: boolean; error?: string }> {
    try {
      // 1. Login via proxy para obter tokens opacos (arquitetura keyless)
      const response = await supabase.functions.invoke('auth-proxy', {
        body: { action: 'login', email, password },
      });
      
      if (response.error || !response.data?.success) {
        return { 
          success: false, 
          error: response.data?.error || response.error?.message || 'Login failed' 
        };
      }
      
      // 2. Armazenar tokens opacos
      TokenManager.setTokens(response.data.opaqueToken, response.data.csrfToken);
      
      // 3. HÍBRIDO: Também fazer login nativo para permitir queries diretas com RLS
      // Isso é necessário para componentes que ainda usam supabase client diretamente
      // (ex: TeamMemberModal, BasicInfoForm para buscar profiles)
      try {
        await supabase.auth.signInWithPassword({ email, password });
      } catch (nativeLoginError) {
        // Se falhar, não é crítico - as operações via proxy ainda funcionam
        console.warn('Native Supabase login failed (non-critical):', nativeLoginError);
      }
      
      return { success: true };
    } catch (error: any) {
      return { success: false, error: error.message };
    }
  },
  
  /**
   * Logout
   */
  async signOut(): Promise<void> {
    const tokens = TokenManager.getTokens();
    
    if (tokens) {
      try {
        await supabase.functions.invoke('auth-proxy', {
          body: { 
            action: 'logout', 
            opaqueToken: tokens.opaqueToken,
            csrfToken: tokens.csrfToken,
          },
        });
      } catch (e) {
        // Ignore errors on logout
      }
    }
    
    TokenManager.clearTokens();
    
    // Também fazer logout do Supabase nativo (para limpar cookies)
    await supabase.auth.signOut();
  },
  
  /**
   * Verificar se está autenticado
   */
  isAuthenticated(): boolean {
    return TokenManager.hasTokens();
  },
  
  /**
   * Validar sessão atual
   * Retorna dados completos do usuário do auth-proxy
   */
  async validateSession(): Promise<{ 
    valid: boolean; 
    userId?: string;
    user?: {
      id: string;
      email?: string;
      displayName?: string;
      fotoPerfil?: string | null;
      userRole?: string;
      userType?: string;
      cargo?: string | null;
      systemRole?: string;
    };
    transientError?: boolean;
    errorMessage?: string;
  }> {
    const tokens = TokenManager.getTokens();
    
    if (!tokens) {
      return { valid: false };
    }
    
    try {
      const response = await supabase.functions.invoke('auth-proxy', {
        body: { 
          action: 'validate', 
          opaqueToken: tokens.opaqueToken,
          csrfToken: tokens.csrfToken,
        },
      });

      // Erro de transporte (rede/5xx) — manter tokens e permitir refresh posterior.
      if (response.error) {
        console.warn('[secureAuth] validateSession transport error (keeping tokens):', response.error.message);
        return { valid: false, transientError: true, errorMessage: response.error.message };
      }
      
      if (response.data?.success && response.data?.valid) {
        // Atualizar CSRF token se foi rotacionado
        if (response.data.csrfToken) {
          TokenManager.setTokens(tokens.opaqueToken, response.data.csrfToken);
        }
        return { 
          valid: true, 
          userId: response.data.userId,
          user: response.data.user,
        };
      }

      // NÃO limpar tokens aqui — deixa o caller tentar refresh.
      return { valid: false, transientError: false, errorMessage: response.data?.error || 'Session validation failed' };
    } catch (e: any) {
      console.warn('[secureAuth] validateSession exception (keeping tokens):', e?.message || e);
      return { valid: false, transientError: true, errorMessage: e?.message || 'Unknown error' };
    }
  },
  
  /**
   * Renovar sessão (rotação de tokens)
   * Tenta renovar o JWT interno e o token opaco
   */
  async refreshSession(): Promise<boolean> {
    const tokens = TokenManager.getTokens();
    
    if (!tokens) {
      console.log('[secureAuth] No tokens to refresh');
      return false;
    }
    
    try {
      console.log('[secureAuth] Attempting session refresh...');
      
      const response = await supabase.functions.invoke('auth-proxy', {
        body: { 
          action: 'refresh', 
          opaqueToken: tokens.opaqueToken,
          csrfToken: tokens.csrfToken,
        },
      });
      
      if (response.data?.success && response.data?.opaqueToken) {
        // Atualizar tokens locais com os novos
        TokenManager.setTokens(response.data.opaqueToken, response.data.csrfToken);
        console.log('[secureAuth] Session refreshed successfully');
        
        // Se o JWT não pôde ser renovado, apenas loggar (sessão continua válida via opaque token)
        if (response.data.jwtRefreshFailed) {
          console.warn('[secureAuth] JWT refresh failed but opaque session is still valid');
        }
        
        // Também atualizar sessão nativa do Supabase se existir
        try {
          await supabase.auth.refreshSession();
        } catch (e) {
          // Não crítico - operações via proxy ainda funcionam
          console.warn('[secureAuth] Native session refresh failed (non-critical)');
        }
        
        return true;
      }
      
      // IMPORTANTE: NÃO limpar tokens aqui!
      // O auth-proxy pode ter retornado erro temporário, mas o opaque token
      // ainda é válido por 365 dias. O validate continuará funcionando.
      console.warn('[secureAuth] Refresh response unsuccessful, keeping tokens:', response.data?.error || 'Unknown error');
      
      // Se foi erro de transporte (rede), manter tokens
      if (response.error) {
        console.warn('[secureAuth] Transport error on refresh, keeping tokens');
        return false;
      }
      
      // Só limpar tokens se o servidor explicitamente disse que a sessão é inválida (401)
      // E NÃO é um erro de JWT refresh (que o servidor agora trata graciosamente)
      return false;
    } catch (e: any) {
      // Erro de rede — NUNCA limpar tokens
      console.error('[secureAuth] Refresh network error (keeping tokens):', e.message);
      return false;
    }
  },
};

/**
 * Builder de query para o proxy
 */
class SecureQueryBuilder {
  private request: ProxyRequest;
  
  constructor(table: string) {
    this.request = {
      operation: 'select',
      table,
    };
  }
  
  select(columns: string = '*'): SecureQueryBuilder {
    this.request.select = columns;
    return this;
  }
  
  eq(column: string, value: any): SecureQueryBuilder {
    this.request.filters = this.request.filters || [];
    this.request.filters.push({ column, operator: 'eq', value });
    return this;
  }
  
  neq(column: string, value: any): SecureQueryBuilder {
    this.request.filters = this.request.filters || [];
    this.request.filters.push({ column, operator: 'neq', value });
    return this;
  }
  
  gt(column: string, value: any): SecureQueryBuilder {
    this.request.filters = this.request.filters || [];
    this.request.filters.push({ column, operator: 'gt', value });
    return this;
  }
  
  gte(column: string, value: any): SecureQueryBuilder {
    this.request.filters = this.request.filters || [];
    this.request.filters.push({ column, operator: 'gte', value });
    return this;
  }
  
  lt(column: string, value: any): SecureQueryBuilder {
    this.request.filters = this.request.filters || [];
    this.request.filters.push({ column, operator: 'lt', value });
    return this;
  }
  
  lte(column: string, value: any): SecureQueryBuilder {
    this.request.filters = this.request.filters || [];
    this.request.filters.push({ column, operator: 'lte', value });
    return this;
  }
  
  like(column: string, value: string): SecureQueryBuilder {
    this.request.filters = this.request.filters || [];
    this.request.filters.push({ column, operator: 'like', value });
    return this;
  }
  
  ilike(column: string, value: string): SecureQueryBuilder {
    this.request.filters = this.request.filters || [];
    this.request.filters.push({ column, operator: 'ilike', value });
    return this;
  }
  
  in(column: string, values: any[]): SecureQueryBuilder {
    this.request.filters = this.request.filters || [];
    this.request.filters.push({ column, operator: 'in', value: values });
    return this;
  }
  
  not(column: string, operator: 'is' | 'eq', value: any): SecureQueryBuilder {
    this.request.filters = this.request.filters || [];
    const notOperator: FilterOperator = operator === 'is' ? 'not_is' : 'not_eq';
    this.request.filters.push({ column, operator: notOperator, value });
    return this;
  }
  
  is(column: string, value: null | boolean): SecureQueryBuilder {
    this.request.filters = this.request.filters || [];
    this.request.filters.push({ column, operator: 'is', value });
    return this;
  }
  
  order(column: string, options?: { ascending?: boolean }): SecureQueryBuilder {
    this.request.order = { column, ascending: options?.ascending ?? true };
    return this;
  }
  
  limit(count: number): SecureQueryBuilder {
    this.request.limit = count;
    return this;
  }
  
  range(from: number, to: number): SecureQueryBuilder {
    this.request.offset = from;
    this.request.limit = to - from + 1;
    return this;
  }
  
  single(): SecureQueryBuilder {
    this.request.single = true;
    return this;
  }
  
  maybeSingle(): SecureQueryBuilder {
    this.request.maybeSingle = true;
    return this;
  }
  
  async insert(data: Record<string, any> | Array<Record<string, any>>): Promise<{ data: any; error: any }> {
    this.request.operation = 'insert';
    this.request.data = data;
    return this.execute();
  }
  
  async update(data: Record<string, any>): Promise<{ data: any; error: any }> {
    this.request.operation = 'update';
    this.request.data = data;
    return this.execute();
  }
  
  async delete(): Promise<{ data: any; error: any }> {
    this.request.operation = 'delete';
    return this.execute();
  }
  
  async execute(): Promise<{ data: any; error: any }> {
    const tokens = TokenManager.getTokens();
    
    if (!tokens) {
      return { data: null, error: { message: 'Not authenticated' } };
    }
    
    try {
      const response = await fetch(
        `${SUPABASE_FUNCTIONS_URL}/data-proxy`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-opaque-token': tokens.opaqueToken,
            'x-csrf-token': tokens.csrfToken,
          },
          body: JSON.stringify(this.request),
        }
      );
      
      const result = await response.json();
      
      if (result.success) {
        return { data: result.data, error: null };
      }
      
      return { data: null, error: { message: result.error } };
    } catch (error: any) {
      return { data: null, error: { message: error.message } };
    }
  }
  
  // Alias para execute quando usado como select
  then<TResult>(
    onfulfilled?: (value: { data: any; error: any }) => TResult | PromiseLike<TResult>
  ): Promise<TResult> {
    return this.execute().then(onfulfilled);
  }
}

/**
 * Cliente seguro para operações de banco de dados
 * API similar ao supabase client, mas usando o proxy
 */
export const secureClient = {
  from(table: string): SecureQueryBuilder {
    return new SecureQueryBuilder(table);
  },
  
  async rpc(
    functionName: string, 
    params?: Record<string, any>
  ): Promise<{ data: any; error: any }> {
    const tokens = TokenManager.getTokens();
    
    if (!tokens) {
      return { data: null, error: { message: 'Not authenticated' } };
    }
    
    try {
      const response = await fetch(
        `${SUPABASE_FUNCTIONS_URL}/data-proxy`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-opaque-token': tokens.opaqueToken,
            'x-csrf-token': tokens.csrfToken,
          },
          body: JSON.stringify({
            operation: 'rpc',
            table: '',
            functionName,
            functionParams: params,
          }),
        }
      );
      
      const result = await response.json();
      
      if (result.success) {
        return { data: result.data, error: null };
      }
      
      return { data: null, error: { message: result.error } };
    } catch (error: any) {
      return { data: null, error: { message: error.message } };
    }
  },
};

/**
 * Cliente para Entity APIs específicas
 * Segue o padrão de uma função por entidade
 */
export const entityApi = {
  /**
   * Chamada genérica para Entity APIs
   */
  async call<T = any>(
    endpoint: string,
    action: string,
    data?: Record<string, any>
  ): Promise<{ data: T | null; error: any }> {
    const tokens = TokenManager.getTokens();
    
    if (!tokens) {
      return { data: null, error: { message: 'Not authenticated' } };
    }
    
    try {
      const response = await fetch(
        `${SUPABASE_FUNCTIONS_URL}/${endpoint}`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-opaque-token': tokens.opaqueToken,
            'x-csrf-token': tokens.csrfToken,
          },
          body: JSON.stringify({ action, ...data }),
        }
      );
      
      const result = await response.json();
      
      if (result.success) {
        // Compatibilidade: algumas Edge Functions retornam payload no topo
        // (ex.: { success: true, stats: {...} }) ao invés de { success: true, data: {...} }.
        const payload =
          result.data !== undefined
            ? result.data
            : Object.fromEntries(Object.entries(result).filter(([key]) => key !== 'success'));

        return { data: payload as T, error: null };
      }
      
      const errorMessage =
        typeof result.error === 'string'
          ? result.error
          : result.error?.message || 'Request failed';
      return { data: null, error: { message: errorMessage } };
    } catch (error: any) {
      return { data: null, error: { message: error.message } };
    }
  },
  
  // Projects API (ações em português: criar, ler, atualizar, deletar, listar)
  projects: {
    list: (params?: { page?: number; limit?: number; status?: string; cliente?: string; busca?: string }) => 
      entityApi.call('projects-api', 'listar', params || {}),
    get: (id: string) => entityApi.call('projects-api', 'ler', { id }),
    create: (data: Record<string, any>) => entityApi.call('projects-api', 'criar', data),
    update: (id: string, data: Record<string, any>) => entityApi.call('projects-api', 'atualizar', { id, ...data }),
    delete: (id: string) => entityApi.call('projects-api', 'deletar', { id }),
    listAdmin: (params?: { page?: number; limit?: number; busca?: string }) =>
      entityApi.call('projects-api', 'listar_admin', params || {}),
    deleteAdmin: (id: string) => entityApi.call('projects-api', 'deletar_admin', { id }),
    syncSharepoint: (id: string) => entityApi.call('projects-api', 'sync_sharepoint', { id }),
    manageTaskFolder: (data: { project_id: string; task_id?: string; deliverable_id?: string; action: 'create' | 'delete'; deliverable_name?: string; task_name?: string; folder_id?: string }) =>
      entityApi.call('projects-api', 'manage_task_folder', data),
    regenerateProjectSheet: (id: string) => entityApi.call('projects-api', 'regenerate_project_sheet', { id }),
  },
  
  // Profiles API (ações em português: ler, atualizar, listar)
  profiles: {
    list: (params?: { page?: number; limit?: number; userRole?: string; busca?: string }) => 
      entityApi.call('profiles-api', 'listar', params || {}),
    get: (id?: string) => entityApi.call('profiles-api', 'ler', id ? { id } : {}),
    update: (id: string, data: Record<string, any>) => 
      entityApi.call('profiles-api', 'atualizar', { id, ...data }),
  },
  
  // Agents API
  agents: {
    list: (filters?: { category?: string; status?: string; agent_type?: string; buscar?: string }) => 
      entityApi.call('agents-api', 'listar', filters || {}),
    get: (id: string) => entityApi.call('agents-api', 'ler', { id }),
    create: (data: Record<string, any>) => entityApi.call('agents-api', 'criar', data),
    update: (id: string, data: Record<string, any>) => entityApi.call('agents-api', 'atualizar', { id, ...data }),
    delete: (id: string) => entityApi.call('agents-api', 'deletar', { id }),
  },
  
  // Kanban API (ações em português conforme padrão do backend)
  kanban: {
    list: (projectId: string) => entityApi.call('kanban-api', 'listar', { projectId }),
    get: (id: string) => entityApi.call('kanban-api', 'ler', { id }),
    create: (data: Record<string, any>) => entityApi.call('kanban-api', 'criar', { entityType: 'board', projectId: data.project_id, name: data.name }),
    update: (id: string, data: Record<string, any>) => entityApi.call('kanban-api', 'atualizar', { entityType: 'board', id, ...data }),
    delete: (id: string) => entityApi.call('kanban-api', 'deletar', { entityType: 'board', id }),
    // Columns
    createColumn: (kanbanId: string, data: Record<string, any>) => 
      entityApi.call('kanban-api', 'criar', { entityType: 'column', kanbanId, ...data }),
    updateColumn: (id: string, data: Record<string, any>) => 
      entityApi.call('kanban-api', 'atualizar', { entityType: 'column', id, ...data }),
    deleteColumn: (id: string) => 
      entityApi.call('kanban-api', 'deletar', { entityType: 'column', id }),
    // Tasks
    createTask: (columnId: string, data: Record<string, any>) => 
      entityApi.call('kanban-api', 'criar', { entityType: 'task', columnId, ...data }),
    updateTask: (id: string, data: Record<string, any>) => 
      entityApi.call('kanban-api', 'atualizar', { entityType: 'task', id, ...data }),
    deleteTask: (id: string) => 
      entityApi.call('kanban-api', 'deletar', { entityType: 'task', id }),
  },
  
  // Messages API
  messages: {
    listBlocks: (projectId: string) => entityApi.call('messages-api', 'list_blocks', { project_id: projectId }),
    getBlock: (id: string) => entityApi.call('messages-api', 'read_block', { id }),
    createBlock: (data: Record<string, any>) => entityApi.call('messages-api', 'create_block', data),
    updateBlock: (id: string, data: Record<string, any>) => entityApi.call('messages-api', 'update_block', { id, ...data }),
    deleteBlock: (id: string) => entityApi.call('messages-api', 'delete_block', { id }),
    // Messages
    listMessages: (blockId: string, limit?: number) => 
      entityApi.call('messages-api', 'list_messages', { block_id: blockId, limit }),
    createMessage: (blockId: string, content: string) => 
      entityApi.call('messages-api', 'create_message', { block_id: blockId, content }),
    deleteMessage: (id: string) => 
      entityApi.call('messages-api', 'delete_message', { id }),
    // Members
    listMembers: (blockId: string) => 
      entityApi.call('messages-api', 'list_members', { block_id: blockId }),
    addMember: (blockId: string, userId: string) => 
      entityApi.call('messages-api', 'add_member', { block_id: blockId, user_id: userId }),
    removeMember: (blockId: string, userId: string) => 
      entityApi.call('messages-api', 'remove_member', { block_id: blockId, user_id: userId }),
    updateMemberPosition: (blockId: string, userId: string, x: number, y: number) =>
      entityApi.call('messages-api', 'update_member_position', { block_id: blockId, user_id: userId, position_x: x, position_y: y }),
    // Notifications
    createNotifications: (messageId: string, blockId: string, userIds: string[]) =>
      entityApi.call('messages-api', 'create_notifications', { message_id: messageId, block_id: blockId, user_ids: userIds }),
  },
  
  // Settings API (clients, sectors, project_types, auth_logs)
  settings: {
    listClients: () => entityApi.call('settings-api', 'listar', { entity: 'clients' }),
    listSectors: () => entityApi.call('settings-api', 'listar', { entity: 'sectors' }),
    listProjectTypes: () => entityApi.call('settings-api', 'listar', { entity: 'project_types' }),
    listAuthLogs: (filters?: { email?: string; event_type?: string; start_date?: string; end_date?: string; limit?: number }) =>
      entityApi.call('settings-api', 'listar', { entity: 'auth_logs', ...filters }),
    create: (entity: string, data: Record<string, any>) => 
      entityApi.call('settings-api', 'criar', { entity, ...data }),
    update: (entity: string, id: string, data: Record<string, any>) => 
      entityApi.call('settings-api', 'atualizar', { entity, id, ...data }),
    delete: (entity: string, id: string) => 
      entityApi.call('settings-api', 'deletar', { entity, id }),
    logAuthEvent: (email: string, eventType: 'login' | 'logout', userId?: string, userAgent?: string) =>
      entityApi.call('settings-api', 'criar', { 
        entity: 'auth_logs', 
        email, 
        event_type: eventType,
        user_id: userId,
        user_agent: userAgent,
      }),
    // Dashboard stats
    getDashboardStats: () => entityApi.call('settings-api', 'dashboard_stats', {}),
  },
  
  // Documents API (agent_documents, project_uploaded_documents)
  documents: {
    // Agent documents
    listAgentDocuments: (projectId: string) => 
      entityApi.call('documents-api', 'listar', { document_type: 'agent', project_id: projectId }),
    getAgentDocument: (id: string) => 
      entityApi.call('documents-api', 'ler', { document_type: 'agent', id }),
    createAgentDocument: (data: Record<string, any>) => 
      entityApi.call('documents-api', 'criar', { document_type: 'agent', ...data }),
    deleteAgentDocument: (id: string) => 
      entityApi.call('documents-api', 'deletar', { document_type: 'agent', id }),
    // Uploaded documents  
    listUploadedDocuments: (projectId: string) => 
      entityApi.call('documents-api', 'listar', { document_type: 'uploaded', project_id: projectId }),
    deleteUploadedDocument: (id: string) => 
      entityApi.call('documents-api', 'deletar', { document_type: 'uploaded', id }),
    // Upload de documentos via edge function (base64 -> Storage + DB)
    uploadDocument: (data: { project_id: string; file_name: string; file_data: string; file_type: string; file_size: number }) =>
      entityApi.call('upload-document', 'upload', data),
  },
  
  // Project Files API (centralized file management)
  projectFiles: {
    list: (projectId: string, filters?: { deliverable_id?: string; task_id?: string }) =>
      entityApi.call('project-files-api', 'listar', { project_id: projectId, ...filters }),
    get: (id: string) => entityApi.call('project-files-api', 'ler', { id }),
    upload: (data: Record<string, any>) => entityApi.call('project-files-api', 'criar', data),
    update: (id: string, data: Record<string, any>) => entityApi.call('project-files-api', 'atualizar', { id, ...data }),
    delete: (id: string) => entityApi.call('project-files-api', 'deletar', { id }),
  },
  
  // Stages API (project_stages)
  stages: {
    list: (projectId: string) => entityApi.call('stages-api', 'list', { project_id: projectId }),
    get: (id: string) => entityApi.call('stages-api', 'read', { id }),
    create: (data: Record<string, any>) => entityApi.call('stages-api', 'create', data),
    update: (id: string, data: Record<string, any>) => entityApi.call('stages-api', 'update', { id, ...data }),
    delete: (id: string) => entityApi.call('stages-api', 'delete', { id }),
  },
  
  // Mind Maps
  mindMaps: {
    list: (projectId: string) => entityApi.call('projects-api', 'list_mind_maps', { project_id: projectId }),
    get: (id: string) => entityApi.call('projects-api', 'read_mind_map', { id }),
    create: (data: Record<string, any>) => entityApi.call('projects-api', 'create_mind_map', data),
    update: (id: string, data: Record<string, any>) => entityApi.call('projects-api', 'update_mind_map', { id, ...data }),
    delete: (id: string) => entityApi.call('projects-api', 'delete_mind_map', { id }),
  },
  
  // Chat Messages (agent_chat_messages)
  chatMessages: {
    list: (projectId: string, agentId: string) => 
      entityApi.call('agents-api', 'list_chat_messages', { project_id: projectId, agent_id: agentId }),
    create: (data: Record<string, any>) => 
      entityApi.call('agents-api', 'create_chat_message', data),
    delete: (projectId: string, agentId: string) => 
      entityApi.call('agents-api', 'delete_chat_messages', { project_id: projectId, agent_id: agentId }),
  },
  
  // Notifications API
  notifications: {
    listAll: (limit?: number) => entityApi.call('notifications-api', 'listar', { limit }),
    listMessages: (limit?: number) => entityApi.call('notifications-api', 'listar_mensagens', { limit }),
    listDocuments: (limit?: number) => entityApi.call('notifications-api', 'listar_documentos', { limit }),
    markAsRead: (id: string, type: 'message' | 'document') => 
      entityApi.call('notifications-api', 'marcar_lida', { id, type }),
    markAllAsRead: () => entityApi.call('notifications-api', 'marcar_todas_lidas'),
  },
  
  // Stage Requests API
  stageRequests: {
    list: (projectId?: string, status?: string) => 
      entityApi.call('stage-requests-api', 'listar', { project_id: projectId, status }),
    approve: (id: string) => entityApi.call('stage-requests-api', 'aprovar', { id }),
    reject: (id: string, reason: string) => entityApi.call('stage-requests-api', 'rejeitar', { id, reason }),
    listDocumentApprovals: (projectId: string) => 
      entityApi.call('stage-requests-api', 'listar_aprovacoes', { project_id: projectId }),
    approveDocument: (notificationId: string) => 
      entityApi.call('stage-requests-api', 'aprovar_documento', { notification_id: notificationId }),
    rejectDocument: (notificationId: string, reason: string) => 
      entityApi.call('stage-requests-api', 'rejeitar_documento', { notification_id: notificationId, reason }),
    approveDocumentDirect: (documentId: string, projectId: string) =>
      entityApi.call('stage-requests-api', 'aprovar_documento_direto', { document_id: documentId, project_id: projectId }),
  },
  
  // Marketing API
  marketing: {
    listNotifications: (limit?: number) => entityApi.call('marketing-api', 'listar_notificacoes', { limit }),
    listDocuments: (limit?: number) => entityApi.call('marketing-api', 'listar_documentos', { limit }),
    listPlans: (limit?: number) => entityApi.call('marketing-api', 'listar_planos', { limit }),
    createNotification: (title: string, description?: string, type?: string) => 
      entityApi.call('marketing-api', 'criar_notificacao', { title, description, notification_type: type }),
    markNotificationAsRead: (id: string) => entityApi.call('marketing-api', 'marcar_notificacao_lida', { id }),
    markAllNotificationsAsRead: (ids?: string[]) => entityApi.call('marketing-api', 'marcar_todas_lidas', { notification_ids: ids }),
    getDashboardStats: () => entityApi.call('marketing-api', 'dashboard_stats'),
  },
};

/**
 * Hook para verificar se deve usar o cliente seguro
 * Ativado para arquitetura keyless
 */
export const useSecureMode = (): boolean => {
  return true;
};

/**
 * Função para verificar se o modo seguro está habilitado
 * Pode ser usada fora de contexto React (em services)
 */
export const isSecureModeEnabled = (): boolean => {
  return TokenManager.hasTokens();
};
