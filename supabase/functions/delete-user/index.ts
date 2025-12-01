import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.39.3'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    // Log environment variables to debug
    const supabaseUrl = Deno.env.get('SUPABASE_URL')
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
    
    console.log('SUPABASE_URL configured:', !!supabaseUrl)
    console.log('SERVICE_ROLE_KEY configured:', !!serviceRoleKey)

    if (!supabaseUrl || !serviceRoleKey) {
      throw new Error('Missing Supabase configuration')
    }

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

    const { userId } = await req.json()

    if (!userId) {
      throw new Error('userId is required')
    }

    console.log('Starting user deletion process for userId:', userId)

    // Use the Admin API to delete user from auth.users
    // This will CASCADE to profiles table due to foreign key constraint
    const { data: deleteData, error: deleteError } = await supabaseAdmin.auth.admin.deleteUser(
      userId,
      true // shouldSoftDelete = false (permanent deletion)
    )

    if (deleteError) {
      console.error('Error deleting user from auth.users:', deleteError)
      throw new Error(`Failed to delete user: ${deleteError.message}`)
    }

    console.log('User deleted successfully:', deleteData)
    console.log('Auth user and related profile deleted via CASCADE')

    return new Response(
      JSON.stringify({ 
        success: true, 
        message: 'User deleted successfully from auth and related tables'
      }),
      { 
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 200,
      },
    )
  } catch (error) {
    console.error('Error deleting user:', error)
    return new Response(
      JSON.stringify({ error: error.message }),
      { 
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 400,
      },
    )
  }
})
