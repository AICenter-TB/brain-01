/**
 * Auth Proxy Edge Function - Arquitetura Keyless
 * 
 * Esta função gerencia todo o fluxo de autenticação com tokens opacos.
 * O frontend NUNCA recebe o JWT real do Supabase, apenas um token opaco.
 * 
 * Ações suportadas:
 * - login: Autentica usuário e retorna token opaco + CSRF token
 * - logout: Revoga sessão opaca
 * - refresh: Renova token opaco (rotação a cada 7 dias)
 * - validate: Valida token opaco e retorna dados do usuário
 * - logout-all: Revoga todas as sessões do usuário
 */

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.39.3'
import { 
  getAllSecurityHeaders, 
  createOptionsResponse, 
  createErrorResponse,
  createSuccessResponse,
  validateRequiredFields,
  isValidEmail,
  secureLog,
  truncateString
} from '../_shared/security.ts'

// Constantes de segurança
const OPAQUE_TOKEN_EXPIRY_DAYS = 7
const MAX_FAILED_ATTEMPTS = 5
const PROGRESSIVE_DELAYS_MS = [0, 1000, 2000, 5000, 10000, 30000]

// Tipos
interface LoginRequest {
  action: 'login'
  email: string
  password: string
  browserFingerprint?: string
}

interface LogoutRequest {
  action: 'logout'
  opaqueToken: string
}

interface RefreshRequest {
  action: 'refresh'
  opaqueToken: string
}

interface ValidateRequest {
  action: 'validate'
  opaqueToken: string
  csrfToken?: string // Obrigatório para operações de escrita
}

interface LogoutAllRequest {
  action: 'logout-all'
  opaqueToken: string
}

type AuthRequest = LoginRequest | LogoutRequest | RefreshRequest | ValidateRequest | LogoutAllRequest

Deno.serve(async (req) => {
  // Handle CORS preflight
  if (req.method === 'OPTIONS') {
    return createOptionsResponse()
  }

  try {
    const body: AuthRequest = await req.json()
    const { action } = body

    // Capturar metadados da requisição para auditoria
    const userAgent = req.headers.get('user-agent') || 'unknown'
    const ipAddress = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 
                      req.headers.get('x-real-ip') || 
                      'unknown'

    secureLog('Auth proxy request', { action, userAgent: truncateString(userAgent, 50) })

    // Criar cliente Supabase com service_role para manipular sessoes_opacas
    const supabaseUrl = Deno.env.get('SUPABASE_URL')
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')

    if (!supabaseUrl || !serviceRoleKey) {
      // Não logar valores; apenas diagnosticar ausência
      secureLog('Missing required env vars for auth-proxy', {
        hasSupabaseUrl: !!supabaseUrl,
        hasServiceRoleKey: !!serviceRoleKey,
      })
      return createErrorResponse('Configuração inválida do servidor (auth-proxy)', 500)
    }

    // Diagnóstico seguro: validar claim "role" da key (sem expor a key)
    // Se a key estiver errada (ex.: anon key), o PostgREST retornará "permission denied".
    // Validamos aqui para falhar rápido com uma mensagem clara.
    const serviceKeyRole = safeGetJwtRole(serviceRoleKey)
    if (serviceKeyRole !== 'service_role') {
      secureLog('Invalid SUPABASE_SERVICE_ROLE_KEY role claim', {
        role: serviceKeyRole ?? 'unreadable',
      })
      return createErrorResponse('Configuração inválida do servidor (service role key)', 500)
    }
    
    const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false
      }
    })

    switch (action) {
      case 'login':
        return await handleLogin(supabaseAdmin, body as LoginRequest, userAgent, ipAddress)
      
      case 'logout':
        return await handleLogout(supabaseAdmin, body as LogoutRequest)
      
      case 'refresh':
        return await handleRefresh(supabaseAdmin, body as RefreshRequest, userAgent, ipAddress)
      
      case 'validate':
        return await handleValidate(supabaseAdmin, body as ValidateRequest)
      
      case 'logout-all':
        return await handleLogoutAll(supabaseAdmin, body as LogoutAllRequest)
      
      default:
        return createErrorResponse('Ação inválida', 400)
    }

  } catch (error) {
    secureLog('Auth proxy error', { 
      error: error instanceof Error ? error.message : 'Unknown error' 
    })
    return createErrorResponse('Erro interno no servidor', 500)
  }
})

/**
 * Extrai a claim `role` de um JWT (ex.: anon/service_role) sem expor o token.
 * Retorna null se não conseguir decodificar.
 */
function safeGetJwtRole(jwt: string): string | null {
  try {
    const parts = jwt.split('.')
    if (parts.length < 2) return null
    const payload = parts[1]

    // base64url -> base64
    const base64 = payload.replace(/-/g, '+').replace(/_/g, '/')
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=')
    const json = atob(padded)
    const parsed = JSON.parse(json)
    return typeof parsed?.role === 'string' ? parsed.role : null
  } catch {
    return null
  }
}

/**
 * Gera token opaco seguro (64 caracteres hex = 32 bytes)
 */
function generateOpaqueToken(): string {
  const bytes = new Uint8Array(32)
  crypto.getRandomValues(bytes)
  return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('')
}

/**
 * Gera CSRF token (32 caracteres hex = 16 bytes)
 */
function generateCsrfToken(): string {
  const bytes = new Uint8Array(16)
  crypto.getRandomValues(bytes)
  return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('')
}

/**
 * Calcula delay progressivo baseado em tentativas falhas
 */
async function applyProgressiveDelay(failedAttempts: number): Promise<void> {
  const delayIndex = Math.min(failedAttempts, PROGRESSIVE_DELAYS_MS.length - 1)
  const delay = PROGRESSIVE_DELAYS_MS[delayIndex]
  if (delay > 0) {
    await new Promise(resolve => setTimeout(resolve, delay))
  }
}

/**
 * LOGIN: Autentica usuário e cria sessão opaca
 */
async function handleLogin(
  supabaseAdmin: ReturnType<typeof createClient>,
  request: LoginRequest,
  userAgent: string,
  ipAddress: string
): Promise<Response> {
  // Validar campos obrigatórios
  const validation = validateRequiredFields(request, ['email', 'password'])
  if (!validation.valid) {
    return createErrorResponse(`Campos obrigatórios: ${validation.missingFields.join(', ')}`, 400)
  }

  // Validar formato de email
  if (!isValidEmail(request.email)) {
    return createErrorResponse('Formato de email inválido', 400)
  }

  // Verificar tentativas falhas anteriores para este email (anti-brute-force)
  const { data: recentSessions } = await supabaseAdmin
    .from('sessoes_opacas')
    .select('failed_attempts')
    .eq('user_agent', userAgent)
    .gte('created_at', new Date(Date.now() - 15 * 60 * 1000).toISOString()) // últimos 15 min
    .order('created_at', { ascending: false })
    .limit(1)

  const previousFailedAttempts = recentSessions?.[0]?.failed_attempts || 0
  
  // Aplicar delay progressivo se houver tentativas falhas
  await applyProgressiveDelay(previousFailedAttempts)

  // Verificar limite máximo de tentativas
  if (previousFailedAttempts >= MAX_FAILED_ATTEMPTS) {
    secureLog('Login blocked - too many attempts', { email: request.email })
    return createErrorResponse('Muitas tentativas. Aguarde alguns minutos.', 429)
  }

  // Autenticar com Supabase Auth
  const { data: authData, error: authError } = await supabaseAdmin.auth.signInWithPassword({
    email: request.email,
    password: request.password
  })

  if (authError || !authData.session) {
    // Incrementar contador de falhas (registrar tentativa falha)
    secureLog('Login failed', { email: request.email, error: authError?.message })
    
    // Registrar tentativa falha para rate limiting
    await supabaseAdmin.from('sessoes_opacas').insert({
      opaque_token: generateOpaqueToken(),
      access_token: 'FAILED_ATTEMPT',
      user_id: '00000000-0000-0000-0000-000000000000',
      csrf_token: generateCsrfToken(),
      user_agent: truncateString(userAgent, 500),
      ip_address: ipAddress,
      failed_attempts: previousFailedAttempts + 1,
      expires_at: new Date(Date.now() + 15 * 60 * 1000).toISOString(), // expira em 15 min
      is_revoked: true // marca como revogado
    })

    return createErrorResponse('Credenciais inválidas', 401)
  }

  // Gerar tokens opacos
  const opaqueToken = generateOpaqueToken()
  const csrfToken = generateCsrfToken()
  const expiresAt = new Date(Date.now() + OPAQUE_TOKEN_EXPIRY_DAYS * 24 * 60 * 60 * 1000)

  // Salvar sessão opaca
  const { error: insertError } = await supabaseAdmin.from('sessoes_opacas').insert({
    opaque_token: opaqueToken,
    access_token: authData.session.access_token,
    refresh_token: authData.session.refresh_token,
    user_id: authData.user.id,
    csrf_token: csrfToken,
    browser_fingerprint: request.browserFingerprint,
    user_agent: truncateString(userAgent, 500),
    ip_address: ipAddress,
    expires_at: expiresAt.toISOString(),
    failed_attempts: 0,
    is_revoked: false
  })

  if (insertError) {
    secureLog('Failed to create opaque session', { error: insertError.message })
    return createErrorResponse('Erro ao criar sessão', 500)
  }

  // Registrar login bem-sucedido no auth_logs
  await supabaseAdmin.from('auth_logs').insert({
    user_id: authData.user.id,
    email: request.email,
    event_type: 'login_success',
    user_agent: truncateString(userAgent, 500),
    ip_address: ipAddress
  })

  secureLog('Login successful', { userId: authData.user.id })

  // Retornar apenas tokens opacos (NUNCA o JWT real)
  return createSuccessResponse({
    opaqueToken,
    csrfToken,
    expiresAt: expiresAt.toISOString(),
    user: {
      id: authData.user.id,
      email: authData.user.email,
      displayName: authData.user.user_metadata?.display_name
    }
  })
}

/**
 * LOGOUT: Revoga sessão opaca específica
 */
async function handleLogout(
  supabaseAdmin: ReturnType<typeof createClient>,
  request: LogoutRequest
): Promise<Response> {
  const validation = validateRequiredFields(request, ['opaqueToken'])
  if (!validation.valid) {
    return createErrorResponse('Token opaco é obrigatório', 400)
  }

  // Buscar e revogar sessão
  const { data: session, error: fetchError } = await supabaseAdmin
    .from('sessoes_opacas')
    .select('id, user_id, access_token')
    .eq('opaque_token', request.opaqueToken)
    .eq('is_revoked', false)
    .single()

  if (fetchError || !session) {
    return createErrorResponse('Sessão não encontrada ou já revogada', 404)
  }

  // Revogar sessão opaca
  await supabaseAdmin
    .from('sessoes_opacas')
    .update({ is_revoked: true })
    .eq('id', session.id)

  // Fazer logout no Supabase Auth também
  try {
    const userClient = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_ANON_KEY')!,
      {
        global: {
          headers: {
            Authorization: `Bearer ${session.access_token}`
          }
        }
      }
    )
    await userClient.auth.signOut()
  } catch {
    // Ignora erros no signOut do Supabase
  }

  secureLog('Logout successful', { userId: session.user_id })

  return createSuccessResponse({ message: 'Logout realizado com sucesso' })
}

/**
 * REFRESH: Renova token opaco (rotação)
 */
async function handleRefresh(
  supabaseAdmin: ReturnType<typeof createClient>,
  request: RefreshRequest,
  userAgent: string,
  ipAddress: string
): Promise<Response> {
  const validation = validateRequiredFields(request, ['opaqueToken'])
  if (!validation.valid) {
    return createErrorResponse('Token opaco é obrigatório', 400)
  }

  // Buscar sessão atual
  const { data: session, error: fetchError } = await supabaseAdmin
    .from('sessoes_opacas')
    .select('*')
    .eq('opaque_token', request.opaqueToken)
    .eq('is_revoked', false)
    .gt('expires_at', new Date().toISOString())
    .single()

  if (fetchError || !session) {
    return createErrorResponse('Sessão inválida ou expirada', 401)
  }

  // Tentar refresh do JWT no Supabase
  const userClient = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_ANON_KEY')!,
    {
      auth: {
        autoRefreshToken: false,
        persistSession: false
      }
    }
  )

  // Usar refresh token para obter novo access token
  const { data: refreshData, error: refreshError } = await userClient.auth.refreshSession({
    refresh_token: session.refresh_token
  })

  if (refreshError || !refreshData.session) {
    // Revogar sessão se refresh falhar
    await supabaseAdmin
      .from('sessoes_opacas')
      .update({ is_revoked: true })
      .eq('id', session.id)
    
    return createErrorResponse('Sessão expirada. Faça login novamente.', 401)
  }

  // Revogar token antigo e criar novo (rotação)
  await supabaseAdmin
    .from('sessoes_opacas')
    .update({ is_revoked: true })
    .eq('id', session.id)

  // Gerar novos tokens
  const newOpaqueToken = generateOpaqueToken()
  const newCsrfToken = generateCsrfToken()
  const newExpiresAt = new Date(Date.now() + OPAQUE_TOKEN_EXPIRY_DAYS * 24 * 60 * 60 * 1000)

  // Criar nova sessão
  await supabaseAdmin.from('sessoes_opacas').insert({
    opaque_token: newOpaqueToken,
    access_token: refreshData.session.access_token,
    refresh_token: refreshData.session.refresh_token,
    user_id: session.user_id,
    csrf_token: newCsrfToken,
    browser_fingerprint: session.browser_fingerprint,
    user_agent: truncateString(userAgent, 500),
    ip_address: ipAddress,
    expires_at: newExpiresAt.toISOString(),
    failed_attempts: 0,
    is_revoked: false
  })

  secureLog('Token refreshed', { userId: session.user_id })

  return createSuccessResponse({
    opaqueToken: newOpaqueToken,
    csrfToken: newCsrfToken,
    expiresAt: newExpiresAt.toISOString()
  })
}

/**
 * VALIDATE: Valida token opaco e retorna dados do usuário
 */
async function handleValidate(
  supabaseAdmin: ReturnType<typeof createClient>,
  request: ValidateRequest
): Promise<Response> {
  const validation = validateRequiredFields(request, ['opaqueToken'])
  if (!validation.valid) {
    return createErrorResponse('Token opaco é obrigatório', 400)
  }

  // Buscar sessão
  const { data: session, error: fetchError } = await supabaseAdmin
    .from('sessoes_opacas')
    .select('*')
    .eq('opaque_token', request.opaqueToken)
    .eq('is_revoked', false)
    .gt('expires_at', new Date().toISOString())
    .single()

  if (fetchError || !session) {
    return createErrorResponse('Sessão inválida ou expirada', 401)
  }

  // Se csrfToken foi fornecido, validar (obrigatório para operações de escrita)
  if (request.csrfToken && request.csrfToken !== session.csrf_token) {
    secureLog('CSRF token mismatch', { userId: session.user_id })
    return createErrorResponse('Token CSRF inválido', 403)
  }

  // Atualizar last_used_at
  await supabaseAdmin
    .from('sessoes_opacas')
    .update({ last_used_at: new Date().toISOString() })
    .eq('id', session.id)

  // Buscar dados do perfil do usuário
  const { data: profile } = await supabaseAdmin
    .from('profiles')
    .select('display_name, email, foto_perfil, user_role, user_type, cargo')
    .eq('id', session.user_id)
    .single()

  // Buscar role do sistema
  const { data: userRole } = await supabaseAdmin
    .from('user_roles')
    .select('role')
    .eq('user_id', session.user_id)
    .single()

  return createSuccessResponse({
    valid: true,
    userId: session.user_id,
    csrfToken: session.csrf_token, // Retornar para uso em formulários
    expiresAt: session.expires_at,
    user: {
      id: session.user_id,
      email: profile?.email,
      displayName: profile?.display_name,
      fotoPerfil: profile?.foto_perfil,
      userRole: profile?.user_role,
      userType: profile?.user_type,
      cargo: profile?.cargo,
      systemRole: userRole?.role || 'user'
    }
  })
}

/**
 * LOGOUT-ALL: Revoga todas as sessões do usuário
 */
async function handleLogoutAll(
  supabaseAdmin: ReturnType<typeof createClient>,
  request: LogoutAllRequest
): Promise<Response> {
  const validation = validateRequiredFields(request, ['opaqueToken'])
  if (!validation.valid) {
    return createErrorResponse('Token opaco é obrigatório', 400)
  }

  // Buscar sessão para obter user_id
  const { data: session, error: fetchError } = await supabaseAdmin
    .from('sessoes_opacas')
    .select('user_id')
    .eq('opaque_token', request.opaqueToken)
    .eq('is_revoked', false)
    .single()

  if (fetchError || !session) {
    return createErrorResponse('Sessão não encontrada', 404)
  }

  // Revogar todas as sessões do usuário
  const { count } = await supabaseAdmin
    .from('sessoes_opacas')
    .update({ is_revoked: true })
    .eq('user_id', session.user_id)
    .eq('is_revoked', false)
    .select('id', { count: 'exact' })

  secureLog('All sessions revoked', { userId: session.user_id, count })

  return createSuccessResponse({ 
    message: 'Todas as sessões foram revogadas',
    sessionsRevoked: count || 0
  })
}
