import { serve } from "https://deno.land/std@0.168.0/http/server.ts"
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import {
  createOptionsResponse,
  createErrorResponse,
  secureLog,
} from '../_shared/security.ts'

serve(async (req) => {
  if (req.method === 'OPTIONS') return createOptionsResponse()

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? ''
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    })

    // ===== KEYLESS AUTH =====
    const opaqueToken = req.headers.get('x-opaque-token')
    const csrfToken = req.headers.get('x-csrf-token')

    if (!opaqueToken || !csrfToken) {
      return createErrorResponse('Missing authorization tokens', 401)
    }

    const { data: session, error: sessionError } = await supabaseAdmin
      .from('sessoes_opacas')
      .select('user_id, csrf_token, expires_at, is_revoked')
      .eq('opaque_token', opaqueToken)
      .single()

    if (sessionError || !session) return createErrorResponse('Invalid session', 401)
    if (session.is_revoked) return createErrorResponse('Session revoked', 401)
    if (new Date(session.expires_at) < new Date()) return createErrorResponse('Session expired', 401)
    if (session.csrf_token !== csrfToken) return createErrorResponse('Invalid CSRF token', 403)

    // ===== ADMIN CHECK =====
    const { data: userRole } = await supabaseAdmin
      .from('user_roles')
      .select('role')
      .eq('user_id', session.user_id)
      .single()

    if (userRole?.role !== 'admin') {
      secureLog('Non-admin attempted permission override', { userId: session.user_id })
      return createErrorResponse('Admin access required', 403)
    }

    // ===== PROCESS REQUEST =====
    const body = await req.json()
    const { action } = body

    if (action === 'toggle') {
      const { userId, permissionGroup, enabled } = body
      if (!userId || !permissionGroup || typeof enabled !== 'boolean') {
        return createErrorResponse('userId, permissionGroup, enabled are required', 400)
      }

      const { error } = await supabaseAdmin
        .from('user_permission_overrides')
        .upsert(
          {
            user_id: userId,
            permission_group: permissionGroup,
            enabled,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'user_id,permission_group' }
        )

      if (error) {
        secureLog('Override upsert failed', { error: error.message })
        return createErrorResponse(error.message, 500)
      }

      // Audit log
      const { data: adminProfile } = await supabaseAdmin
        .from('profiles')
        .select('email')
        .eq('id', session.user_id)
        .single()

      await supabaseAdmin.from('auth_logs').insert({
        event_type: 'permission_changed',
        email: adminProfile?.email || 'unknown',
        user_id: session.user_id,
        user_agent: `Changed "${permissionGroup}" to ${enabled ? 'ON' : 'OFF'} for user ${userId.slice(-6)}`,
      })

      return new Response(JSON.stringify({ success: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
      })
    }

    if (action === 'list_all') {
      const { data, error } = await supabaseAdmin
        .from('user_permission_overrides')
        .select('user_id, permission_group, enabled')

      if (error) return createErrorResponse(error.message, 500)

      return new Response(JSON.stringify({ data }), {
        status: 200,
        headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
      })
    }

    return createErrorResponse('Unknown action', 400)
  } catch (err: any) {
    secureLog('manage-permission-overrides error', { error: err?.message })
    return createErrorResponse(err?.message || 'Internal error', 500)
  }
})
