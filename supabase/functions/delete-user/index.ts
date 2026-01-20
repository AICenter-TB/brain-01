import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.39.3'
import { 
  getAllSecurityHeaders, 
  createOptionsResponse, 
  createErrorResponse,
  validateRequiredFields,
  isValidUUID,
  secureLog 
} from '../_shared/security.ts'

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return createOptionsResponse()
  }

  try {
    const requestBody = await req.json()
    const { userId } = requestBody

    // Validar campo obrigatório
    const validation = validateRequiredFields(requestBody, ['userId'])
    if (!validation.valid) {
      return createErrorResponse('userId é obrigatório', 400)
    }

    // Validar formato UUID
    if (!isValidUUID(userId)) {
      return createErrorResponse('Formato de userId inválido', 400)
    }

    secureLog('Delete user request', { userId })

    // Get Supabase credentials from environment
    const supabaseUrl = Deno.env.get('SUPABASE_URL')
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')

    if (!supabaseUrl || !serviceRoleKey) {
      throw new Error('Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY environment variables')
    }

    // Create admin client with service role key
    const supabaseAdmin = createClient(
      supabaseUrl,
      serviceRoleKey,
      {
        auth: {
          autoRefreshToken: false,
          persistSession: false
        }
      }
    )

    // Delete user from auth.users using admin API
    // This bypasses RLS and will CASCADE to profiles table
    const { error: deleteError } = await supabaseAdmin.auth.admin.deleteUser(userId)

    if (deleteError) {
      secureLog('Error deleting user', { error: deleteError.message })
      throw new Error(`Failed to delete user from auth: ${deleteError.message}`)
    }

    secureLog('User deleted successfully', { userId })

    return new Response(
      JSON.stringify({ 
        success: true, 
        message: 'User permanently deleted from auth.users and all related tables'
      }),
      { 
        headers: { ...getAllSecurityHeaders(), 'Content-Type': 'application/json' },
        status: 200,
      },
    )
  } catch (error) {
    secureLog('Error in delete-user', { error: error instanceof Error ? error.message : 'Unknown' })
    return createErrorResponse(
      error instanceof Error ? error.message : 'Unknown error',
      400
    )
  }
})