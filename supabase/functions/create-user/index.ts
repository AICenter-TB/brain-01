import { serve } from "https://deno.land/std@0.168.0/http/server.ts"
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

serve(async (req) => {
  // Handle CORS preflight requests
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const { email, display_name, password, user_role, system_role, project_assignments, foto_perfil } = await req.json()

    // Create Supabase admin client
    const supabaseAdmin = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
      {
        auth: {
          autoRefreshToken: false,
          persistSession: false
        }
      }
    )

    // Generate temporary password
    const generatePassword = () => {
      const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#$%^&*'
      let password = ''
      for (let i = 0; i < 12; i++) {
        password += chars.charAt(Math.floor(Math.random() * chars.length))
      }
      return password
    }

    const userPassword = password || generatePassword()

    // Create user with admin privileges (without sending email)
    const { data: userData, error: authError } = await supabaseAdmin.auth.admin.createUser({
      email,
      password: userPassword,
      email_confirm: true,
      user_metadata: {
        display_name,
        user_role,
      }
    })

    if (authError || !userData.user) {
      throw new Error(authError?.message || 'Failed to create user')
    }

    // Update profile with user_role and foto_perfil
    const { error: profileError } = await supabaseAdmin
      .from('profiles')
      .update({ 
        user_role: user_role,
        display_name: display_name,
        foto_perfil: foto_perfil || null
      })
      .eq('id', userData.user.id)

    if (profileError) {
      console.error('Error updating profile:', profileError)
    }

    // Assign system role (always upsert to ensure role exists)
    const roleToAssign = system_role === 'admin' ? 'admin' : 'user'
    const { error: roleError } = await supabaseAdmin
      .from('user_roles')
      .upsert({ 
        user_id: userData.user.id, 
        role: roleToAssign 
      }, { 
        onConflict: 'user_id' 
      })

    if (roleError) {
      console.error('Error assigning role:', roleError)
    }

    // Create project role assignments
    if (project_assignments && project_assignments.length > 0) {
      const projectRoles = project_assignments.map((assignment: any) => ({
        user_id: userData.user.id,
        project_id: assignment.project_id,
        role: assignment.role,
        custom_permissions: assignment.custom_permissions || [],
      }))

      const { error: projectRoleError } = await supabaseAdmin
        .from('project_roles')
        .insert(projectRoles)

      if (projectRoleError) {
        console.error('Error assigning project roles:', projectRoleError)
      }
    }

    return new Response(
      JSON.stringify({ 
        success: true, 
        user: userData.user,
        temporaryPassword: password ? undefined : userPassword // Only return generated password
      }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 200,
      },
    )

  } catch (error) {
    console.error('Error:', error)
    return new Response(
      JSON.stringify({ 
        success: false, 
        error: error instanceof Error ? error.message : 'Unknown error occurred'
      }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 400,
      },
    )
  }
})