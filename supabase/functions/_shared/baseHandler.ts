/**
 * BASE HANDLER - Handler base para todas as Edge Functions de entidade
 * 
 * Este módulo fornece:
 * - Validação de tokens opacos e CSRF
 * - Rate limiting por usuário
 * - Headers de segurança OWASP
 * - Cliente Supabase autenticado com RLS
 * 
 * PADRÃO: Cada Edge Function de entidade deve usar este handler base
 * para garantir consistência na segurança e validação.
 */

import { createClient, SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2.56.0';
import {
  getAllSecurityHeaders,
  createErrorResponse,
  createSuccessResponse,
  createOptionsResponse,
  secureLog,
} from './security.ts';

// ============= RATE LIMITING =============

const RATE_LIMIT_WINDOW_MS = 60 * 1000; // 1 minuto
const RATE_LIMIT_MAX_REQUESTS = 100;
const RATE_LIMIT_DELAY_THRESHOLD = 50;
const rateLimitMap = new Map<string, { count: number; resetAt: number }>();

/**
 * Verifica rate limit para um usuário
 * Implementa Progressive Delays após threshold
 */
function checkRateLimit(userId: string): { allowed: boolean; delay: number } {
  const now = Date.now();
  const userLimit = rateLimitMap.get(userId);
  
  // Limpeza periódica de entradas expiradas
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
  
  // Progressive delay após threshold (conforme documento)
  if (userLimit.count > RATE_LIMIT_DELAY_THRESHOLD) {
    const delays = [0, 1000, 2000, 5000, 10000, 30000];
    const delayIndex = Math.min(userLimit.count - RATE_LIMIT_DELAY_THRESHOLD, delays.length - 1);
    return { allowed: true, delay: delays[delayIndex] };
  }
  
  return { allowed: true, delay: 0 };
}

// ============= TIPOS =============

// Ações CRUD padrão em português
export type CrudAction = 'criar' | 'ler' | 'atualizar' | 'deletar' | 'listar';

export interface RequestContext {
  userId: string;
  sessionId: string;
  supabaseUser: SupabaseClient<any>;
  supabaseAdmin: SupabaseClient<any>;
  body: any;
  action: string; // Permite ações customizadas além do CRUD padrão
}

export type ActionHandler = (context: RequestContext) => Promise<Response>;

// Permite handlers CRUD padrão + qualquer ação customizada (ex: list_chat_messages)
export interface EntityHandlerConfig {
  entityName: string;
  handlers: {
    criar?: ActionHandler;
    ler?: ActionHandler;
    atualizar?: ActionHandler;
    deletar?: ActionHandler;
    listar?: ActionHandler;
    // Permite ações customizadas via index signature
    [key: string]: ActionHandler | undefined;
  };
}

// ============= VALIDAÇÃO DE SESSÃO =============

interface SessionData {
  id: string;
  user_id: string;
  access_token: string;
  refresh_token: string | null;
  csrf_token: string;
  failed_attempts: number;
}

/**
 * Valida a sessão do usuário através de tokens opacos
 * 
 * Fluxo:
 * 1. Extrai tokens dos headers
 * 2. Busca sessão na tabela sessoes_opacas
 * 3. Valida CSRF token
 * 4. Aplica rate limiting
 * 5. Retorna cliente autenticado com JWT real
 */
async function validateSession(
  req: Request,
  supabaseAdmin: SupabaseClient<any>
): Promise<{ success: true; context: Omit<RequestContext, 'body' | 'action'> } | { success: false; response: Response }> {
  
  // Extrair tokens dos headers
  const opaqueToken = req.headers.get('x-opaque-token');
  const csrfToken = req.headers.get('x-csrf-token');

  if (!opaqueToken || !csrfToken) {
    secureLog('BaseHandler: Tokens de autenticação ausentes');
    return { 
      success: false, 
      response: createErrorResponse('Autenticação requerida', 401) 
    };
  }

  // Buscar sessão pelo opaque token (incluindo refresh_token para renovação)
  const { data: session, error: sessionError } = await supabaseAdmin
    .from('sessoes_opacas')
    .select('id, user_id, access_token, refresh_token, csrf_token, failed_attempts')
    .eq('opaque_token', opaqueToken)
    .eq('is_revoked', false)
    .gt('expires_at', new Date().toISOString())
    .single();

  if (sessionError || !session) {
    secureLog('BaseHandler: Sessão inválida ou expirada');
    return { 
      success: false, 
      response: createErrorResponse('Sessão inválida', 401) 
    };
  }

  const typedSession = session as SessionData;

  // Validar CSRF token
  if (typedSession.csrf_token !== csrfToken) {
    secureLog('BaseHandler: CSRF token inválido', { userId: typedSession.user_id });
    
    // Incrementar tentativas falhas (anti-brute-force)
    await supabaseAdmin
      .from('sessoes_opacas')
      .update({ failed_attempts: typedSession.failed_attempts + 1 })
      .eq('id', typedSession.id);
    
    // Revogar se muitas tentativas
    if (typedSession.failed_attempts >= 4) {
      await supabaseAdmin
        .from('sessoes_opacas')
        .update({ is_revoked: true })
        .eq('id', typedSession.id);
    }
    
    return { 
      success: false, 
      response: createErrorResponse('Validação CSRF falhou', 403) 
    };
  }

  // Verificar rate limit
  const rateLimit = checkRateLimit(typedSession.user_id);
  
  if (!rateLimit.allowed) {
    secureLog('BaseHandler: Rate limit excedido', { userId: typedSession.user_id });
    return { 
      success: false, 
      response: createErrorResponse('Limite de requisições excedido. Tente novamente mais tarde.', 429) 
    };
  }
  
  // Aplicar delay progressivo se necessário
  if (rateLimit.delay > 0) {
    await new Promise(resolve => setTimeout(resolve, rateLimit.delay));
  }

  // Atualizar last_used_at
  await supabaseAdmin
    .from('sessoes_opacas')
    .update({ last_used_at: new Date().toISOString() })
    .eq('id', typedSession.id);

  const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
  
  // Função auxiliar para tentar renovar o token JWT
  async function tryRefreshToken(): Promise<string | null> {
    if (!typedSession.refresh_token) {
      secureLog('BaseHandler: Sem refresh_token para renovar sessão');
      return null;
    }
    
    try {
      // Criar cliente temporário para renovar sessão
      const tempClient = createClient(supabaseUrl, anonKey);
      const { data: refreshData, error: refreshError } = await tempClient.auth.refreshSession({
        refresh_token: typedSession.refresh_token,
      });
      
      if (refreshError || !refreshData.session) {
        secureLog('BaseHandler: Falha ao renovar token', { error: refreshError?.message });
        return null;
      }
      
      // Atualizar tokens na tabela sessoes_opacas
      await supabaseAdmin
        .from('sessoes_opacas')
        .update({
          access_token: refreshData.session.access_token,
          refresh_token: refreshData.session.refresh_token,
        })
        .eq('id', typedSession.id);
      
      secureLog('BaseHandler: Token renovado com sucesso', { userId: typedSession.user_id });
      return refreshData.session.access_token;
    } catch (err: any) {
      secureLog('BaseHandler: Erro ao renovar token', { error: err.message });
      return null;
    }
  }

  // Verificar se o JWT está expirado decodificando-o
  let accessToken = typedSession.access_token;
  try {
    const payloadBase64 = accessToken.split('.')[1];
    const payload = JSON.parse(atob(payloadBase64));
    const exp = payload.exp * 1000; // JWT exp é em segundos
    
    // Se expirou ou vai expirar em menos de 60 segundos, renovar
    if (Date.now() > exp - 60000) {
      secureLog('BaseHandler: JWT expirado ou prestes a expirar, tentando renovar');
      const newToken = await tryRefreshToken();
      if (newToken) {
        accessToken = newToken;
      } else {
        // Se não conseguiu renovar, revogar sessão
        await supabaseAdmin
          .from('sessoes_opacas')
          .update({ is_revoked: true })
          .eq('id', typedSession.id);
        
        return {
          success: false,
          response: createErrorResponse('Sessão expirada. Faça login novamente.', 401),
        };
      }
    }
  } catch (decodeError) {
    secureLog('BaseHandler: Erro ao decodificar JWT, tentando renovar');
    const newToken = await tryRefreshToken();
    if (newToken) {
      accessToken = newToken;
    }
  }

  // Criar cliente autenticado com o JWT (renovado se necessário)
  // Isso garante que o RLS seja aplicado corretamente
  const supabaseUser = createClient(supabaseUrl, anonKey, {
    global: {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    },
  });

  return {
    success: true,
    context: {
      userId: typedSession.user_id,
      sessionId: typedSession.id,
      supabaseUser,
      supabaseAdmin,
    },
  };
}

// ============= HANDLER PRINCIPAL =============

/**
 * Cria um handler HTTP para uma entidade seguindo o padrão CRUD
 * 
 * PADRÃO DO DOCUMENTO:
 * - Função única por entidade
 * - Identifica ação (criar, ler, atualizar, deletar, listar)
 * - Executa o bloco de código correspondente
 * 
 * @param config Configuração da entidade com handlers CRUD
 */
export function createEntityHandler(config: EntityHandlerConfig) {
  return async (req: Request): Promise<Response> => {
    // Handle CORS preflight
    if (req.method === 'OPTIONS') {
      return createOptionsResponse();
    }

    try {
      // Apenas POST é permitido (action no body)
      if (req.method !== 'POST') {
        return createErrorResponse('Método não permitido', 405);
      }

      // Criar cliente admin para validar sessão
      // NOTA: Usado APENAS para validação de sessão, não para queries de dados
      const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
      const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
      const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey);

      // Validar sessão
      const sessionResult = await validateSession(req, supabaseAdmin);
      
      if (!sessionResult.success) {
        return sessionResult.response;
      }

      // Parse do body
      const body = await req.json();
      
      // Validar ação - permite ações padrão CRUD E ações customizadas registradas no handler
      const action = body.action as string;
      if (!action) {
        return createErrorResponse('Ação não especificada', 400);
      }

      // Verificar se handler existe para a ação (inclui ações padrão E customizadas)
      const handler = config.handlers[action as keyof typeof config.handlers];
      if (!handler) {
        const availableActions = Object.keys(config.handlers).join(', ');
        return createErrorResponse(`Ação '${action}' não disponível. Ações disponíveis: ${availableActions}`, 400);
      }

      // Construir contexto completo
      const context: RequestContext = {
        ...sessionResult.context,
        body,
        action,
      };

      // Executar handler específico
      secureLog(`${config.entityName}: Executando ação`, { 
        action, 
        userId: context.userId 
      });

      return await handler(context);

    } catch (error: any) {
      secureLog(`${config.entityName}: Erro inesperado`, { error: error.message });
      return createErrorResponse('Erro interno do servidor', 500);
    }
  };
}

// ============= HELPERS =============

/**
 * Helper para validar campos obrigatórios no body
 */
export function validateRequiredFields(
  body: Record<string, any>,
  fields: string[]
): { valid: boolean; missing: string[] } {
  const missing = fields.filter(field => body[field] === undefined || body[field] === null);
  return {
    valid: missing.length === 0,
    missing,
  };
}

/**
 * Helper para validar UUID
 */
export function isValidUUID(value: string): boolean {
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  return typeof value === 'string' && uuidRegex.test(value);
}

// Re-exportar funções de segurança para uso nos handlers
export { createSuccessResponse, createErrorResponse, secureLog };
