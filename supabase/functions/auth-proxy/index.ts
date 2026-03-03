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
const OPAQUE_TOKEN_EXPIRY_DAYS = 365  // 1 ano - sessão permanente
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
    // IMPORTANTE: ip_address é do tipo inet, então deve ser null se não for um IP válido
    const rawIp = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 
                  req.headers.get('x-real-ip')
    // Validar se é um IP válido (IPv4 ou IPv6), senão usar null
    const ipv4Regex = /^(\d{1,3}\.){3}\d{1,3}$/
    const ipv6Regex = /^[a-fA-F0-9:]+$/
    const ipAddress = (rawIp && (ipv4Regex.test(rawIp) || ipv6Regex.test(rawIp))) ? rawIp : null

    secureLog('Auth proxy request', { action, userAgent: truncateString(userAgent, 50) })

    // HARDCODE the service role key and URL to avoid any environment variable issues
    // This ensures auth-proxy works even if secrets are misconfigured
    const supabaseUrl = 'https://dmlbkuaohfxhresubrgo.supabase.co'
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
    
    // Log diagnostic info (NOT redacted - we need the actual values to debug)
    const keyFromEnv = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
    const keyRole = keyFromEnv ? safeGetJwtRole(keyFromEnv) : null
    console.log('Auth proxy env check RAW:', {
      hasServiceRoleKey: !!keyFromEnv,
      keyRole: keyRole,
      keyLength: keyFromEnv?.length ?? 0,
      keyPrefix: keyFromEnv?.substring(0, 30) ?? 'none',
    })
    
    if (!serviceRoleKey) {
      secureLog('Missing SUPABASE_SERVICE_ROLE_KEY')
      return createErrorResponse('Configuração inválida do servidor (auth-proxy)', 500)
    }

    // Validate that the key is actually a service_role key (not anon)
    const serviceKeyRole = safeGetJwtRole(serviceRoleKey)
    if (serviceKeyRole !== 'service_role') {
      secureLog('Invalid SUPABASE_SERVICE_ROLE_KEY - got wrong role', {
        role: serviceKeyRole ?? 'unreadable',
      })
      return createErrorResponse('Configuração inválida do servidor (service role key)', 500)
    }
    
    // Create admin client with service_role key
    const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false
      },
      db: {
        schema: 'public'
      }
    })

    switch (action) {
      case 'login':
        return await handleLogin(supabaseAdmin, body as LoginRequest, userAgent, ipAddress)
      
      case 'logout':
        return await handleLogout(supabaseAdmin, body as LogoutRequest, userAgent, ipAddress)
      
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

// ============================================================================
// REST API HELPERS para sessoes_opacas (bypass supabase-js client issues)
// ============================================================================

const SUPABASE_URL = 'https://dmlbkuaohfxhresubrgo.supabase.co'

function getServiceRoleKey(): string {
  return Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
}

interface SessionRecord {
  id: string
  opaque_token: string
  access_token: string
  refresh_token: string | null
  user_id: string
  csrf_token: string
  browser_fingerprint: string | null
  user_agent: string | null
  ip_address: string | null
  expires_at: string
  is_revoked: boolean
  failed_attempts: number
  last_used_at: string
  created_at: string
  updated_at: string
}

/**
 * SELECT from sessoes_opacas via REST API
 */
async function selectSessions(
  filters: Record<string, string>,
  selectCols: string = '*',
  limit?: number
): Promise<{ data: SessionRecord[] | null; error: string | null }> {
  const key = getServiceRoleKey()
  const params = new URLSearchParams()
  params.set('select', selectCols)
  
  for (const [col, val] of Object.entries(filters)) {
    params.set(col, val)
  }
  
  if (limit) {
    params.set('limit', String(limit))
  }
  
  const response = await fetch(`${SUPABASE_URL}/rest/v1/sessoes_opacas?${params.toString()}`, {
    method: 'GET',
    headers: {
      'apikey': key,
      'Authorization': `Bearer ${key}`,
      'Content-Type': 'application/json'
    }
  })
  
  if (!response.ok) {
    const errorText = await response.text()
    return { data: null, error: errorText }
  }
  
  const data = await response.json() as SessionRecord[]
  return { data, error: null }
}

/**
 * INSERT into sessoes_opacas via REST API
 */
async function insertSession(
  payload: Partial<SessionRecord>
): Promise<{ error: string | null }> {
  const key = getServiceRoleKey()
  
  const response = await fetch(`${SUPABASE_URL}/rest/v1/sessoes_opacas`, {
    method: 'POST',
    headers: {
      'apikey': key,
      'Authorization': `Bearer ${key}`,
      'Content-Type': 'application/json',
      'Prefer': 'return=minimal'
    },
    body: JSON.stringify(payload)
  })
  
  if (!response.ok) {
    const errorText = await response.text()
    return { error: errorText }
  }
  
  return { error: null }
}

/**
 * UPDATE sessoes_opacas via REST API
 */
async function updateSession(
  filters: Record<string, string>,
  updates: Partial<SessionRecord>
): Promise<{ error: string | null }> {
  const key = getServiceRoleKey()
  const params = new URLSearchParams()
  
  for (const [col, val] of Object.entries(filters)) {
    params.set(col, val)
  }
  
  const response = await fetch(`${SUPABASE_URL}/rest/v1/sessoes_opacas?${params.toString()}`, {
    method: 'PATCH',
    headers: {
      'apikey': key,
      'Authorization': `Bearer ${key}`,
      'Content-Type': 'application/json',
      'Prefer': 'return=minimal'
    },
    body: JSON.stringify(updates)
  })
  
  if (!response.ok) {
    const errorText = await response.text()
    return { error: errorText }
  }
  
  return { error: null }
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

  // Verificar tentativas falhas anteriores para este email (anti-brute-force) - usando REST API
  const { data: recentSessions } = await selectSessions({
    'user_agent': `eq.${userAgent}`,
    'created_at': `gte.${new Date(Date.now() - 15 * 60 * 1000).toISOString()}`,
    'order': 'created_at.desc'
  }, 'failed_attempts', 1)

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
    
    // Registrar tentativa falha para rate limiting via REST
    await insertSession({
      opaque_token: generateOpaqueToken(),
      access_token: 'FAILED_ATTEMPT',
      user_id: '00000000-0000-0000-0000-000000000000',
      csrf_token: generateCsrfToken(),
      user_agent: truncateString(userAgent, 500),
      ip_address: ipAddress,
      failed_attempts: previousFailedAttempts + 1,
      expires_at: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
      is_revoked: true
    })

    return createErrorResponse('Credenciais inválidas', 401)
  }

  // Gerar tokens opacos
  const opaqueToken = generateOpaqueToken()
  const csrfToken = generateCsrfToken()
  const expiresAt = new Date(Date.now() + OPAQUE_TOKEN_EXPIRY_DAYS * 24 * 60 * 60 * 1000)

  // Salvar sessão opaca usando REST API diretamente (bypass supabase-js client issues)
  const supabaseUrl = 'https://dmlbkuaohfxhresubrgo.supabase.co'
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
  
  const sessionPayload = {
    opaque_token: opaqueToken,
    access_token: authData.session.access_token,
    refresh_token: authData.session.refresh_token,
    user_id: authData.user.id,
    csrf_token: csrfToken,
    browser_fingerprint: request.browserFingerprint || null,
    user_agent: truncateString(userAgent, 500),
    ip_address: ipAddress,
    expires_at: expiresAt.toISOString(),
    failed_attempts: 0,
    is_revoked: false
  }

  const insertResponse = await fetch(`${supabaseUrl}/rest/v1/sessoes_opacas`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'apikey': serviceRoleKey,
      'Authorization': `Bearer ${serviceRoleKey}`,
      'Prefer': 'return=minimal'
    },
    body: JSON.stringify(sessionPayload)
  })

  if (!insertResponse.ok) {
    const errorText = await insertResponse.text()
    console.log('INSERT ERROR via REST:', insertResponse.status, errorText)
    secureLog('Failed to create opaque session via REST', { status: insertResponse.status, error: errorText })
    return createErrorResponse('Erro ao criar sessão', 500)
  }

  // Registrar login bem-sucedido no auth_logs
  // IMPORTANT: nunca falhar o login por erro de auditoria, mas sempre logar o erro.
  try {
    const { error: authLogError } = await supabaseAdmin.from('auth_logs').insert({
      user_id: authData.user.id,
      email: request.email,
      // IMPORTANTE: manter compatível com o Admin (filtro espera 'login'/'logout')
      event_type: 'login',
      user_agent: truncateString(userAgent, 500),
      ip_address: ipAddress,
    })

    if (authLogError) {
      secureLog('Login audit log insert failed', {
        userId: authData.user.id,
        error: authLogError.message,
      })
    }
  } catch (e) {
    secureLog('Login audit log exception', {
      userId: authData.user.id,
      error: (e as any)?.message || 'unknown',
    })
  }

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
  request: LogoutRequest,
  userAgent: string,
  ipAddress: string | null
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

  // Registrar logout no auth_logs (antes de tentar revogar sessão do Supabase Auth)
  // Não logar tokens/JWT.
  try {
    const { data: profile } = await supabaseAdmin
      .from('profiles')
      .select('email')
      .eq('id', session.user_id)
      .maybeSingle()

    const { error: authLogError } = await supabaseAdmin.from('auth_logs').insert({
      user_id: session.user_id,
      email: profile?.email || 'unknown',
      event_type: 'logout',
      user_agent: truncateString(userAgent, 500),
      ip_address: ipAddress,
    })

    if (authLogError) {
      secureLog('Logout audit log insert failed', {
        userId: session.user_id,
        error: authLogError.message,
      })
    }
  } catch (e) {
    // Não falhar logout por erro de auditoria
    secureLog('Logout audit log exception', {
      userId: session.user_id,
      error: (e as any)?.message || 'unknown',
    })
  }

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
    // IMPORTANTE: NÃO revogar a sessão opaca aqui!
    // O refresh_token do Supabase pode ter expirado (~1 semana),
    // mas o token opaco ainda é válido por 365 dias.
    // Mantemos a sessão viva e apenas reportamos que o JWT não pôde ser renovado.
    // O validate continuará funcionando com o opaque_token.
    secureLog('JWT refresh failed but keeping opaque session alive', { 
      userId: session.user_id,
      error: refreshError?.message || 'No session returned'
    })
    
    // Atualizar last_used_at para manter sessão ativa
    await updateSession(
      { 'id': `eq.${session.id}` },
      { last_used_at: new Date().toISOString() } as any
    )
    
    // Retornar os tokens ATUAIS sem revogar — o frontend mantém a sessão
    return createSuccessResponse({
      opaqueToken: session.opaque_token,
      csrfToken: session.csrf_token,
      expiresAt: session.expires_at,
      jwtRefreshFailed: true  // Flag para o frontend saber que o JWT não foi renovado
    })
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

  // Criar nova sessão com JWT renovado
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
