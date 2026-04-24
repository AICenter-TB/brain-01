import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.56.0';
import {
  getAllSecurityHeaders,
  createErrorResponse,
  createSuccessResponse,
  createOptionsResponse,
  validateRequiredFields,
  isValidUUID,
  sanitizeString,
  secureLog,
} from '../_shared/security.ts';

/**
 * DATA-PROXY: Proxy Central para operações de banco de dados
 * 
 * Esta função atua como intermediário entre o frontend e o Supabase,
 * garantindo que as chaves do Supabase nunca sejam expostas no cliente.
 * 
 * O frontend envia apenas o opaque_token (armazenado em cookie/localStorage),
 * e esta função recupera o JWT real da tabela sessoes_opacas para fazer
 * as chamadas autenticadas ao banco.
 * 
 * Fluxo:
 * 1. Frontend envia opaque_token + csrf_token + operação desejada
 * 2. Proxy valida tokens na tabela sessoes_opacas
 * 3. Proxy executa operação usando o JWT real do usuário
 * 4. RLS é aplicado normalmente pelo Supabase
 * 5. Resultado é retornado ao frontend
 * 
 * Rate Limiting:
 * - 100 requisições por minuto por usuário
 * - Progressive delay após 50 requisições
 */

// Rate limiting configuration
const RATE_LIMIT_WINDOW_MS = 60 * 1000; // 1 minuto
const RATE_LIMIT_MAX_REQUESTS = 100;
const RATE_LIMIT_DELAY_THRESHOLD = 50;
const rateLimitMap = new Map<string, { count: number; resetAt: number }>();

function checkRateLimit(userId: string): { allowed: boolean; delay: number } {
  const now = Date.now();
  const userLimit = rateLimitMap.get(userId);
  
  // Limpar entradas expiradas periodicamente
  if (rateLimitMap.size > 1000) {
    for (const [key, value] of rateLimitMap.entries()) {
      if (value.resetAt < now) {
        rateLimitMap.delete(key);
      }
    }
  }
  
  if (!userLimit || userLimit.resetAt < now) {
    rateLimitMap.set(userId, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return { allowed: true, delay: 0 };
  }
  
  userLimit.count++;
  
  if (userLimit.count > RATE_LIMIT_MAX_REQUESTS) {
    return { allowed: false, delay: 0 };
  }
  
  // Progressive delay após threshold
  if (userLimit.count > RATE_LIMIT_DELAY_THRESHOLD) {
    const delayMs = Math.min(
      (userLimit.count - RATE_LIMIT_DELAY_THRESHOLD) * 100,
      5000
    );
    return { allowed: true, delay: delayMs };
  }
  
  return { allowed: true, delay: 0 };
}

// Operações permitidas pelo proxy
type ProxyOperation = 
  | 'select'
  | 'insert'
  | 'update'
  | 'delete'
  | 'rpc';

interface ProxyRequest {
  operation: ProxyOperation;
  table: string;
  // Para select
  select?: string;
  filters?: Array<{ column: string; operator: string; value: any }>;
  order?: { column: string; ascending?: boolean };
  limit?: number;
  offset?: number;
  single?: boolean;
  maybeSingle?: boolean;
  // Para insert/update
  data?: Record<string, any> | Array<Record<string, any>>;
  // Para RPC
  functionName?: string;
  functionParams?: Record<string, any>;
}

// Tabelas públicas permitidas (adicione mais conforme necessário)
const ALLOWED_TABLES = [
  'projects',
  'profiles',
  'project_stages',
  'project_team_members',
  'project_objectives',
  'project_priorities',
  'project_scope_areas',
  'project_preferences',
  'project_actions',
  'project_roles',
  'project_methodologies',
  'project_deliverables',
  'project_tasks',
  'agents',
  'agent_documents',
  'agent_chat_messages',
  'kanban',
  'kanban_columns',
  'kanban_tasks',
  'messages',
  'message_blocks',
  'message_block_members',
  'mind_maps',
  'clients',
  'sectors',
  'project_types',
  'stages',
  'stage_categories',
  'document_notifications',
  'project_uploaded_documents',
  'stage_completion_requests',
  'documents',
  'project_slides',
  'project_deliverable_assignees',
  'project_task_assignees',
  'project_files',
  'stage_agents',
];

// RPCs permitidas
const ALLOWED_RPCS = [
  'match_documents',
  'get_user_permissions',
  'get_user_role',
  'is_project_member',
  'has_project_permission',
  'get_user_project_role',
];

Deno.serve(async (req) => {
  // Handle CORS preflight
  if (req.method === 'OPTIONS') {
    return createOptionsResponse();
  }

  try {
    // Apenas POST é permitido para o proxy
    if (req.method !== 'POST') {
      return createErrorResponse('Method not allowed', 405);
    }

    // Extrair tokens dos headers
    const opaqueToken = req.headers.get('x-opaque-token');
    const csrfToken = req.headers.get('x-csrf-token');

    if (!opaqueToken || !csrfToken) {
      secureLog('Proxy: Missing authentication tokens');
      return createErrorResponse('Authentication required', 401);
    }

    // Parse do body
    const body: ProxyRequest = await req.json();
    
    // Validar operação
    if (!body.operation || !['select', 'insert', 'update', 'delete', 'rpc'].includes(body.operation)) {
      return createErrorResponse('Invalid operation', 400);
    }

    // Validar tabela/função
    if (body.operation === 'rpc') {
      if (!body.functionName || !ALLOWED_RPCS.includes(body.functionName)) {
        secureLog('Proxy: Blocked RPC call', { functionName: body.functionName });
        return createErrorResponse('Function not allowed', 403);
      }
    } else {
      if (!body.table || !ALLOWED_TABLES.includes(body.table)) {
        secureLog('Proxy: Blocked table access', { table: body.table });
        return createErrorResponse('Table not allowed', 403);
      }
    }

    // Criar cliente admin para validar sessão
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey);

    // Buscar sessão pelo opaque token
    const { data: session, error: sessionError } = await supabaseAdmin
      .from('sessoes_opacas')
      .select('*')
      .eq('opaque_token', opaqueToken)
      .eq('is_revoked', false)
      .gt('expires_at', new Date().toISOString())
      .single();

    if (sessionError || !session) {
      secureLog('Proxy: Invalid or expired session');
      return createErrorResponse('Invalid session', 401);
    }

    // Validar CSRF token
    if (session.csrf_token !== csrfToken) {
      secureLog('Proxy: CSRF token mismatch', { userId: session.user_id });
      
      // Incrementar tentativas falhas (anti-brute-force)
      await supabaseAdmin
        .from('sessoes_opacas')
        .update({ failed_attempts: session.failed_attempts + 1 })
        .eq('id', session.id);
      
      // Revogar se muitas tentativas
      if (session.failed_attempts >= 4) {
        await supabaseAdmin
          .from('sessoes_opacas')
          .update({ is_revoked: true })
          .eq('id', session.id);
      }
      
      return createErrorResponse('CSRF validation failed', 403);
    }

    // Verificar rate limit
    const rateLimit = checkRateLimit(session.user_id);
    
    if (!rateLimit.allowed) {
      secureLog('Proxy: Rate limit exceeded', { userId: session.user_id });
      return createErrorResponse('Rate limit exceeded. Try again later.', 429);
    }
    
    // Aplicar delay progressivo se necessário
    if (rateLimit.delay > 0) {
      await new Promise(resolve => setTimeout(resolve, rateLimit.delay));
    }

    // Atualizar last_used_at
    await supabaseAdmin
      .from('sessoes_opacas')
      .update({ last_used_at: new Date().toISOString() })
      .eq('id', session.id);

    // Criar cliente autenticado com o JWT do usuário
    // Isso garante que o RLS seja aplicado corretamente
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;

    const createUserClient = (accessToken: string): any =>
      createClient(supabaseUrl, anonKey, {
        auth: {
          autoRefreshToken: false,
          persistSession: false,
        },
        global: {
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },
        },
      });

    let currentAccessToken: string = session.access_token;
    let didRefresh = false;

    /**
     * Refresh do JWT quando expirar.
     * - Usa refresh_token armazenado em sessoes_opacas
     * - Atualiza a sessão no banco
     * - Retorna novo access token
     */
    const refreshJwtIfPossible = async (): Promise<string | null> => {
      if (!session.refresh_token) {
        return null;
      }

      try {
        const refreshClient = createClient(supabaseUrl, anonKey, {
          auth: {
            autoRefreshToken: false,
            persistSession: false,
          },
        });

        const { data: refreshData, error: refreshError } = await refreshClient.auth.refreshSession({
          refresh_token: session.refresh_token,
        });

        if (refreshError || !refreshData.session) {
          secureLog('Proxy: JWT refresh failed', {
            userId: session.user_id,
            error: refreshError?.message || 'unknown',
          });
          return null;
        }

        const newAccessToken = refreshData.session.access_token;
        const newRefreshToken = refreshData.session.refresh_token;

        // Atualizar sessão opaca com tokens novos
        const { error: updateError } = await supabaseAdmin
          .from('sessoes_opacas')
          .update({
            access_token: newAccessToken,
            refresh_token: newRefreshToken,
            last_used_at: new Date().toISOString(),
          })
          .eq('id', session.id);

        if (updateError) {
          secureLog('Proxy: Failed to persist refreshed JWT', {
            userId: session.user_id,
            error: updateError.message,
          });
          // Mesmo se falhar persistência, ainda tentamos usar o token novo nessa request.
        }

        didRefresh = true;
        return newAccessToken;
      } catch (e: any) {
        secureLog('Proxy: JWT refresh exception', {
          userId: session.user_id,
          error: e?.message || 'unknown',
        });
        return null;
      }
    };

    const executeOperation = async (supabaseUser: ReturnType<typeof createClient>) => {
      let result;

      switch (body.operation) {
        case 'select': {
          let query = supabaseUser.from(body.table).select(body.select || '*');

          // Aplicar filtros
          if (body.filters && Array.isArray(body.filters)) {
            for (const filter of body.filters) {
              const { column, operator, value } = filter;
              switch (operator) {
                case 'eq': query = query.eq(column, value); break;
                case 'neq': query = query.neq(column, value); break;
                case 'gt': query = query.gt(column, value); break;
                case 'gte': query = query.gte(column, value); break;
                case 'lt': query = query.lt(column, value); break;
                case 'lte': query = query.lte(column, value); break;
                case 'like': query = query.like(column, value); break;
                case 'ilike': query = query.ilike(column, value); break;
                case 'in': query = query.in(column, value); break;
                case 'is': query = query.is(column, value); break;
                case 'not_is': query = query.not(column, 'is', value); break;
                case 'not_eq': query = query.not(column, 'eq', value); break;
              }
            }
          }

          // Ordenação
          if (body.order) {
            query = query.order(body.order.column, { ascending: body.order.ascending ?? true });
          }

          // Paginação
          if (body.limit) {
            query = query.limit(body.limit);
          }
          if (body.offset) {
            query = query.range(body.offset, body.offset + (body.limit || 10) - 1);
          }

          // Single or maybeSingle
          if (body.single) {
            result = await query.single();
          } else if (body.maybeSingle) {
            result = await query.maybeSingle();
          } else {
            result = await query;
          }
          break;
        }

        case 'insert': {
          if (!body.data) {
            return { error: { message: 'Data required for insert' }, data: null };
          }
          result = await supabaseUser.from(body.table).insert(body.data).select();
          break;
        }

        case 'update': {
          if (!body.data || !body.filters || body.filters.length === 0) {
            return { error: { message: 'Data and filters required for update' }, data: null };
          }

          let query = supabaseUser.from(body.table).update(body.data);

          // Aplicar filtros (obrigatório para update)
          for (const filter of body.filters) {
            const { column, operator, value } = filter;
            if (operator === 'eq') {
              query = query.eq(column, value);
            }
          }

          result = await query.select();
          break;
        }

        case 'delete': {
          if (!body.filters || body.filters.length === 0) {
            return { error: { message: 'Filters required for delete' }, data: null };
          }

          let query = supabaseUser.from(body.table).delete();

          // Aplicar filtros (obrigatório para delete)
          for (const filter of body.filters) {
            const { column, operator, value } = filter;
            if (operator === 'eq') {
              query = query.eq(column, value);
            }
          }

          result = await query.select();
          break;
        }

        case 'rpc': {
          result = await supabaseUser.rpc(body.functionName!, body.functionParams || {});
          break;
        }
      }

      return result;
    };

    // Executar operação com retry único em caso de JWT expirado
    let supabaseUser = createUserClient(currentAccessToken);
    let result = await executeOperation(supabaseUser);

    const isJwtExpired =
      !!result?.error &&
      (result.error.message === 'JWT expired' || result.error.code === 'PGRST303');

    if (isJwtExpired && !didRefresh) {
      const refreshedToken = await refreshJwtIfPossible();
      if (!refreshedToken) {
        // Revogar sessão opaca se não conseguimos renovar
        await supabaseAdmin.from('sessoes_opacas').update({ is_revoked: true }).eq('id', session.id);
        return createErrorResponse('Session expired. Please sign in again.', 401);
      }

      currentAccessToken = refreshedToken;
      supabaseUser = createUserClient(currentAccessToken);
      result = await executeOperation(supabaseUser);
    }

    if (result.error) {
      secureLog('Proxy: Database error', { 
        operation: body.operation,
        table: body.table || body.functionName,
        errorCode: result.error.code,
        refreshed: didRefresh,
      });
      return createErrorResponse(result.error.message, 400);
    }

    secureLog('Proxy: Operation successful', {
      operation: body.operation,
      table: body.table || body.functionName,
      userId: session.user_id,
    });

    return createSuccessResponse({ data: result.data });

  } catch (error) {
    secureLog('Proxy: Unexpected error', { error: error.message });
    return createErrorResponse('Internal server error', 500);
  }
});
