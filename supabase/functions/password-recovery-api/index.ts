/**
 * PASSWORD-RECOVERY-API - Edge Function para recuperação de senha segura
 * 
 * Fluxo Keyless para recuperação de senha:
 * 1. Usuário solicita recuperação (envia email)
 * 2. Supabase envia email com link/token
 * 3. Usuário clica no link e define nova senha
 * 
 * Esta função NÃO expõe chaves do Supabase no frontend.
 */

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.56.0';
import {
  getAllSecurityHeaders,
  createErrorResponse,
  createSuccessResponse,
  createOptionsResponse,
  secureLog,
} from '../_shared/security.ts';

// ============= CORS HEADERS =============

const corsHeaders = {
  'Access-Control-Allow-Origin': 'https://brain.thebakery.com',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

// ============= RATE LIMITING =============

const rateLimitMap = new Map<string, { count: number; resetAt: number }>();
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000; // 15 minutos
const RATE_LIMIT_MAX_REQUESTS = 3; // Máximo 3 tentativas por 15 minutos

function checkRateLimit(email: string): boolean {
  const now = Date.now();
  const key = email.toLowerCase();
  const limit = rateLimitMap.get(key);
  
  if (!limit || limit.resetAt < now) {
    rateLimitMap.set(key, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return true;
  }
  
  if (limit.count >= RATE_LIMIT_MAX_REQUESTS) {
    return false;
  }
  
  limit.count++;
  return true;
}

// ============= VALIDAÇÕES =============

function isValidEmail(email: string): boolean {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(email);
}

function isStrongPassword(password: string): { valid: boolean; message?: string } {
  if (password.length < 12) {
    return { valid: false, message: 'A senha deve ter no mínimo 12 caracteres' };
  }
  
  if (!/[a-z]/.test(password)) {
    return { valid: false, message: 'A senha deve conter pelo menos uma letra minúscula' };
  }
  
  if (!/[A-Z]/.test(password)) {
    return { valid: false, message: 'A senha deve conter pelo menos uma letra maiúscula' };
  }
  
  if (!/[0-9]/.test(password)) {
    return { valid: false, message: 'A senha deve conter pelo menos um número' };
  }
  
  if (!/[!@#$%^&*(),.?":{}|<>]/.test(password)) {
    return { valid: false, message: 'A senha deve conter pelo menos um caractere especial' };
  }
  
  // Verificar sequências comuns
  const commonSequences = ['123456', 'password', 'qwerty', 'abc123', 'senha123'];
  const lowerPassword = password.toLowerCase();
  for (const seq of commonSequences) {
    if (lowerPassword.includes(seq)) {
      return { valid: false, message: 'A senha contém uma sequência muito comum' };
    }
  }
  
  return { valid: true };
}

// ============= HANDLERS =============

interface RequestBody {
  action: 'request_reset' | 'confirm_reset' | 'update_password';
  email?: string;
  token?: string;
  new_password?: string;
  access_token?: string;
}

Deno.serve(async (req: Request) => {
  // Handle CORS preflight
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    // Apenas POST permitido
    if (req.method !== 'POST') {
      return createErrorResponse('Método não permitido', 405);
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });

    const body: RequestBody = await req.json();

    switch (body.action) {
      case 'request_reset': {
        // Solicitar reset de senha
        if (!body.email || !isValidEmail(body.email)) {
          return createErrorResponse('Email inválido', 400);
        }

        // Rate limiting por email
        if (!checkRateLimit(body.email)) {
          secureLog('password-recovery: Rate limit excedido', { email: body.email.substring(0, 3) + '***' });
          return createErrorResponse('Muitas tentativas. Tente novamente em 15 minutos.', 429);
        }

        // Usar o Supabase Auth para enviar email de recuperação
        const { error } = await supabaseAdmin.auth.resetPasswordForEmail(body.email, {
          redirectTo: `${req.headers.get('origin') || Deno.env.get('SITE_URL')}/auth?mode=reset`,
        });

        if (error) {
          secureLog('password-recovery: Erro ao enviar email de reset', { error: error.message });
          // Não revelar se o email existe ou não (segurança)
        }

        // Sempre retornar sucesso para não revelar se o email existe
        return createSuccessResponse({ 
          message: 'Se o email estiver cadastrado, você receberá um link de recuperação.' 
        });
      }

      case 'update_password': {
        // Atualizar senha após clicar no link
        if (!body.access_token) {
          return createErrorResponse('Token de acesso não fornecido', 400);
        }

        if (!body.new_password) {
          return createErrorResponse('Nova senha não fornecida', 400);
        }

        // Validar força da senha
        const passwordCheck = isStrongPassword(body.new_password);
        if (!passwordCheck.valid) {
          return createErrorResponse(passwordCheck.message || 'Senha fraca', 400);
        }

        // Usar o token para criar cliente autenticado
        const supabaseUser = createClient(supabaseUrl, Deno.env.get('SUPABASE_ANON_KEY')!, {
          global: {
            headers: {
              Authorization: `Bearer ${body.access_token}`,
            },
          },
        });

        // Atualizar senha
        const { error } = await supabaseUser.auth.updateUser({
          password: body.new_password,
        });

        if (error) {
          secureLog('password-recovery: Erro ao atualizar senha', { error: error.message });
          return createErrorResponse('Erro ao atualizar senha. Token pode ter expirado.', 400);
        }

        secureLog('password-recovery: Senha atualizada com sucesso');
        return createSuccessResponse({ message: 'Senha atualizada com sucesso!' });
      }

      default:
        return createErrorResponse('Ação inválida', 400);
    }

  } catch (error: any) {
    secureLog('password-recovery: Erro inesperado', { error: error.message });
    return createErrorResponse('Erro interno do servidor', 500);
  }
});
