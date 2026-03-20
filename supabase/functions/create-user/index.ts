import { serve } from "https://deno.land/std@0.168.0/http/server.ts"
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { 
  getAllSecurityHeaders, 
  createOptionsResponse, 
  createErrorResponse,
  validateRequiredFields,
  isValidEmail,
  secureLog 
} from '../_shared/security.ts'

serve(async (req) => {
  // Handle CORS preflight requests
  if (req.method === 'OPTIONS') {
    return createOptionsResponse()
  }

  try {
    const requestBody = await req.json()
    const { email, display_name, password, user_role, system_role, project_assignments, foto_perfil } = requestBody

    // Validar campos obrigatórios
    const validation = validateRequiredFields(requestBody, ['email'])
    if (!validation.valid) {
      return createErrorResponse(`Campos obrigatórios ausentes: ${validation.missingFields.join(', ')}`, 400)
    }

    // Validar formato do email
    if (!isValidEmail(email)) {
      return createErrorResponse('Formato de email inválido', 400)
    }

    // Log seguro - não expõe dados sensíveis
    secureLog('Creating user', { email, display_name, user_role, system_role })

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

    // Generate temporary password with strong requirements
    const generatePassword = () => {
      const upperChars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'
      const lowerChars = 'abcdefghijklmnopqrstuvwxyz'
      const numbers = '0123456789'
      const symbols = '!@#$%^&*'
      const allChars = upperChars + lowerChars + numbers + symbols
      
      // Garantir pelo menos um de cada tipo
      let password = ''
      password += upperChars.charAt(Math.floor(Math.random() * upperChars.length))
      password += lowerChars.charAt(Math.floor(Math.random() * lowerChars.length))
      password += numbers.charAt(Math.floor(Math.random() * numbers.length))
      password += symbols.charAt(Math.floor(Math.random() * symbols.length))
      
      // Completar até 12 caracteres
      for (let i = 4; i < 12; i++) {
        password += allChars.charAt(Math.floor(Math.random() * allChars.length))
      }
      
      // Embaralhar
      return password.split('').sort(() => Math.random() - 0.5).join('')
    }

    const userPassword = password || generatePassword()

    // Try to create user with admin privileges (without sending email)
    let userId: string

    const { data: userData, error: authError } = await supabaseAdmin.auth.admin.createUser({
      email,
      password: userPassword,
      email_confirm: true,
      user_metadata: {
        display_name,
        user_role,
      }
    })

    if (authError) {
      // If user already exists, find them and update instead
      if (authError.message?.includes('already been registered')) {
        secureLog('User already exists, finding and updating', { email })
        
        const { data: existingUsers, error: listError } = await supabaseAdmin.auth.admin.listUsers()
        if (listError) throw new Error('Failed to find existing user')
        
        const existingUser = existingUsers.users.find(u => u.email === email)
        if (!existingUser) throw new Error('User exists in auth but could not be found')
        
        userId = existingUser.id

        // Update password if provided
        if (password) {
          await supabaseAdmin.auth.admin.updateUserById(userId, { password: userPassword })
        }
      } else {
        secureLog('Error creating user in auth', { error: authError.message })
        throw new Error(authError.message || 'Failed to create user')
      }
    } else if (!userData.user) {
      throw new Error('Failed to create user')
    } else {
      userId = userData.user.id
    }

    secureLog('User created successfully', { userId: userData.user.id })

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
      secureLog('Error updating profile', { error: profileError.message })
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
      secureLog('Error assigning role', { error: roleError.message })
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
        secureLog('Error assigning project roles', { error: projectRoleError.message })
      }
    }

    // Log user creation to auth_logs
    await supabaseAdmin.from('auth_logs').insert({
      event_type: 'user_created',
      email: email,
      user_id: userData.user.id,
      user_agent: `Created by admin. Role: ${user_role || 'especialista'}, System: ${system_role || 'user'}`,
    })

    return new Response(
      JSON.stringify({ 
        success: true, 
        user: { id: userData.user.id, email: userData.user.email },
        temporaryPassword: password ? undefined : userPassword // Only return generated password
      }),
      {
        headers: { ...getAllSecurityHeaders(), 'Content-Type': 'application/json' },
        status: 200,
      },
    )

  } catch (error) {
    secureLog('Error in create-user', { error: error instanceof Error ? error.message : 'Unknown error' })
    return createErrorResponse(
      error instanceof Error ? error.message : 'Unknown error occurred',
      400
    )
  }
})