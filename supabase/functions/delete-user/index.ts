import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.39.3'
import { 
  getAllSecurityHeaders, 
  createOptionsResponse, 
  createErrorResponse,
  createSuccessResponse,
  validateRequiredFields,
  isValidUUID,
  secureLog 
} from '../_shared/security.ts'

Deno.serve(async (req) => {
  // Handle CORS preflight
  if (req.method === 'OPTIONS') {
    return createOptionsResponse()
  }

  try {
    // Get Supabase credentials
    const supabaseUrl = Deno.env.get('SUPABASE_URL')
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')

    if (!supabaseUrl || !serviceRoleKey) {
      throw new Error('Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY environment variables')
    }

    // Create admin client
    const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false }
    })

    // ===== KEYLESS AUTHENTICATION =====
    const opaqueToken = req.headers.get('x-opaque-token')
    const csrfToken = req.headers.get('x-csrf-token')

    if (!opaqueToken || !csrfToken) {
      secureLog('Missing auth tokens')
      return createErrorResponse('Missing authorization tokens', 401)
    }

    // Validate session from sessoes_opacas table
    const { data: session, error: sessionError } = await supabaseAdmin
      .from('sessoes_opacas')
      .select('id, user_id, csrf_token, expires_at, is_revoked, access_token')
      .eq('opaque_token', opaqueToken)
      .single()

    if (sessionError || !session) {
      secureLog('Invalid opaque token', { error: sessionError?.message })
      return createErrorResponse('Invalid session', 401)
    }

    // Validate session state
    if (session.is_revoked) {
      secureLog('Session revoked', { userId: session.user_id })
      return createErrorResponse('Session revoked', 401)
    }

    if (new Date(session.expires_at) < new Date()) {
      secureLog('Session expired', { userId: session.user_id })
      return createErrorResponse('Session expired', 401)
    }

    // Validate CSRF token
    if (session.csrf_token !== csrfToken) {
      secureLog('CSRF token mismatch', { userId: session.user_id })
      return createErrorResponse('Invalid CSRF token', 403)
    }

    // Check if user is admin
    const { data: userRole } = await supabaseAdmin
      .from('user_roles')
      .select('role')
      .eq('user_id', session.user_id)
      .single()

    if (userRole?.role !== 'admin') {
      secureLog('Non-admin user attempted delete', { userId: session.user_id })
      return createErrorResponse('Admin access required', 403)
    }

    // ===== PROCESS REQUEST =====
    const requestBody = await req.json()
    const { userId } = requestBody

    // Validate required field
    const validation = validateRequiredFields(requestBody, ['userId'])
    if (!validation.valid) {
      return createErrorResponse('userId is required', 400)
    }

    // Validate UUID format
    if (!isValidUUID(userId)) {
      return createErrorResponse('Invalid userId format', 400)
    }

    // Prevent self-deletion
    if (userId === session.user_id) {
      return createErrorResponse('Cannot delete yourself', 400)
    }

    // Prevent deleting the last admin
    const { data: targetRole } = await supabaseAdmin
      .from('user_roles')
      .select('role')
      .eq('user_id', userId)
      .single()

    if (targetRole?.role === 'admin') {
      const { count } = await supabaseAdmin
        .from('user_roles')
        .select('*', { count: 'exact', head: true })
        .eq('role', 'admin')

      if ((count ?? 0) <= 1) {
        secureLog('Attempted to delete last admin', { targetUserId: userId })
        return createErrorResponse('Cannot delete the last admin user', 400)
      }
    }

    secureLog('Delete user request', { targetUserId: userId, adminUserId: session.user_id })

    // Reassign projects owned by the target user to the admin performing the deletion
    const { error: reassignError } = await supabaseAdmin
      .from('projects')
      .update({ user_id: session.user_id })
      .eq('user_id', userId)

    if (reassignError) {
      secureLog('Error reassigning projects', { error: reassignError.message })
      return createErrorResponse(`Failed to reassign projects: ${reassignError.message}`, 500)
    }

    // Update project_roles: reassign ownership roles from target user to admin
    await supabaseAdmin
      .from('project_roles')
      .update({ user_id: session.user_id })
      .eq('user_id', userId)
      .eq('role', 'owner')

    // Delete non-owner project_roles for the target user
    await supabaseAdmin
      .from('project_roles')
      .delete()
      .eq('user_id', userId)

    // Clean up user_permission_overrides
    await supabaseAdmin
      .from('user_permission_overrides')
      .delete()
      .eq('user_id', userId)

    // Clean up user_roles
    await supabaseAdmin
      .from('user_roles')
      .delete()
      .eq('user_id', userId)

    // Delete user from auth.users (cascades to profiles)
    const { error: deleteError } = await supabaseAdmin.auth.admin.deleteUser(userId)

    if (deleteError) {
      secureLog('Error deleting user', { error: deleteError.message })
      throw new Error(`Failed to delete user: ${deleteError.message}`)
    }

    // Also clean up any opaque sessions for deleted user
    await supabaseAdmin
      .from('sessoes_opacas')
      .delete()
      .eq('user_id', userId)

    // Log the deletion to auth_logs
    const { data: adminProfile } = await supabaseAdmin
      .from('profiles')
      .select('email')
      .eq('id', session.user_id)
      .single()

    await supabaseAdmin.from('auth_logs').insert({
      event_type: 'user_deleted',
      email: adminProfile?.email || 'unknown',
      user_id: session.user_id,
      user_agent: `Deleted user ${userId.slice(0, 8)}...`,
    })

    secureLog('User deleted successfully', { targetUserId: userId })

    return createSuccessResponse({ 
      success: true, 
      message: 'User permanently deleted'
    })

  } catch (error) {
    secureLog('Error in delete-user', { error: error instanceof Error ? error.message : 'Unknown' })
    return createErrorResponse(
      error instanceof Error ? error.message : 'Unknown error',
      500
    )
  }
})
