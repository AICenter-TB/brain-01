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

// Tipos
type ProxyOperation = 'select' | 'insert' | 'update' | 'delete' | 'rpc';

interface ProxyFilter {
  column: string;
  operator: 'eq' | 'neq' | 'gt' | 'gte' | 'lt' | 'lte' | 'like' | 'ilike' | 'in' | 'is';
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
class TokenManager {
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
   */
  async signIn(email: string, password: string): Promise<{ success: boolean; error?: string }> {
    try {
      const response = await supabase.functions.invoke('auth-proxy', {
        body: { action: 'login', email, password },
      });
      
      if (response.error || !response.data?.success) {
        return { 
          success: false, 
          error: response.data?.error || response.error?.message || 'Login failed' 
        };
      }
      
      // Armazenar tokens opacos
      TokenManager.setTokens(response.data.opaqueToken, response.data.csrfToken);
      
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
   */
  async validateSession(): Promise<{ valid: boolean; userId?: string }> {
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
      
      if (response.data?.success && response.data?.valid) {
        // Atualizar CSRF token se foi rotacionado
        if (response.data.csrfToken) {
          TokenManager.setTokens(tokens.opaqueToken, response.data.csrfToken);
        }
        return { valid: true, userId: response.data.userId };
      }
      
      // Sessão inválida, limpar tokens
      TokenManager.clearTokens();
      return { valid: false };
    } catch (e) {
      return { valid: false };
    }
  },
  
  /**
   * Renovar sessão
   */
  async refreshSession(): Promise<boolean> {
    const tokens = TokenManager.getTokens();
    
    if (!tokens) {
      return false;
    }
    
    try {
      const response = await supabase.functions.invoke('auth-proxy', {
        body: { 
          action: 'refresh', 
          opaqueToken: tokens.opaqueToken,
          csrfToken: tokens.csrfToken,
        },
      });
      
      if (response.data?.success) {
        TokenManager.setTokens(response.data.opaqueToken, response.data.csrfToken);
        return true;
      }
      
      TokenManager.clearTokens();
      return false;
    } catch (e) {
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
        `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/data-proxy`,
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
        `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/data-proxy`,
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
 * Hook para verificar se deve usar o cliente seguro
 * Por enquanto, retorna false para manter compatibilidade
 * Mude para true quando quiser ativar a arquitetura keyless
 */
export const useSecureMode = (): boolean => {
  // TODO: Implementar lógica para ativar/desativar modo seguro
  // Por exemplo, baseado em variável de ambiente ou feature flag
  return false;
};
