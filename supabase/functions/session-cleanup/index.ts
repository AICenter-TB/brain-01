/**
 * Session Cleanup Edge Function - Background Job
 * 
 * Esta função é um cron job que limpa sessões expiradas e revogadas.
 * Deve ser executada periodicamente (recomendado: a cada hora).
 * 
 * Ações realizadas:
 * 1. Revoga sessões expiradas (que ainda não foram marcadas como revogadas)
 * 2. Remove sessões revogadas com mais de 7 dias (mantém para auditoria)
 * 3. Limpa tentativas de login falhas antigas
 * 
 * IMPORTANTE: Esta função usa SERVICE_ROLE_KEY e NÃO deve ser exposta publicamente.
 * Configure no Supabase Dashboard para ser executada como cron job.
 */

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.39.3'
import { 
  getAllSecurityHeaders, 
  createOptionsResponse, 
  createErrorResponse,
  createSuccessResponse,
  secureLog 
} from '../_shared/security.ts'

// Configurações de retenção
const REVOKED_SESSION_RETENTION_DAYS = 7
const FAILED_ATTEMPT_RETENTION_HOURS = 24

Deno.serve(async (req) => {
  // Handle CORS preflight
  if (req.method === 'OPTIONS') {
    return createOptionsResponse()
  }

  try {
    // Verificar se é uma chamada autorizada (cron job ou admin)
    const authHeader = req.headers.get('authorization')
    const cronSecret = Deno.env.get('CRON_SECRET')
    
    // Em produção, validar o secret do cron
    // Por enquanto, verificamos apenas se o header existe
    if (!authHeader) {
      secureLog('Unauthorized session cleanup attempt', {})
      return createErrorResponse('Não autorizado', 401)
    }

    secureLog('Session cleanup started', {})

    // Criar cliente Supabase com service_role
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    
    const supabaseAdmin: any = createClient(supabaseUrl, serviceRoleKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false
      }
    })

    const now = new Date()
    const results = {
      expiredRevoked: 0,
      oldRevokesDeleted: 0,
      failedAttemptsDeleted: 0
    }

    // 1. Revogar sessões expiradas (que ainda não foram marcadas)
    const { count: expiredCount } = await supabaseAdmin
      .from('sessoes_opacas')
      .update({ is_revoked: true })
      .eq('is_revoked', false)
      .lt('expires_at', now.toISOString())
      .select('id', { count: 'exact' })

    results.expiredRevoked = expiredCount || 0

    // 2. Deletar sessões revogadas com mais de 7 dias
    const retentionDate = new Date(now.getTime() - REVOKED_SESSION_RETENTION_DAYS * 24 * 60 * 60 * 1000)
    
    const { count: deletedCount } = await supabaseAdmin
      .from('sessoes_opacas')
      .delete()
      .eq('is_revoked', true)
      .lt('expires_at', retentionDate.toISOString())
      .select('id', { count: 'exact' })

    results.oldRevokesDeleted = deletedCount || 0

    // 3. Limpar tentativas de login falhas antigas (access_token = 'FAILED_ATTEMPT')
    const failedAttemptRetention = new Date(now.getTime() - FAILED_ATTEMPT_RETENTION_HOURS * 60 * 60 * 1000)
    
    const { count: failedDeletedCount } = await supabaseAdmin
      .from('sessoes_opacas')
      .delete()
      .eq('access_token', 'FAILED_ATTEMPT')
      .lt('created_at', failedAttemptRetention.toISOString())
      .select('id', { count: 'exact' })

    results.failedAttemptsDeleted = failedDeletedCount || 0

    secureLog('Session cleanup completed', results)

    return createSuccessResponse({
      message: 'Limpeza de sessões concluída',
      results: {
        expiredSessionsRevoked: results.expiredRevoked,
        oldRevokedSessionsDeleted: results.oldRevokesDeleted,
        failedAttemptsDeleted: results.failedAttemptsDeleted
      }
    })

  } catch (error) {
    secureLog('Session cleanup error', { 
      error: error instanceof Error ? error.message : 'Unknown error' 
    })
    return createErrorResponse('Erro na limpeza de sessões', 500)
  }
})
