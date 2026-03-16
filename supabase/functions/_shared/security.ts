/**
 * Security utilities for Edge Functions
 * 
 * This file contains security-related utilities that should be used
 * across all Edge Functions to ensure consistent security practices.
 */

/**
 * Security Headers - Headers de segurança obrigatórios conforme OWASP
 * 
 * IMPORTANTE: Estes headers devem ser incluídos em TODAS as respostas
 * das Edge Functions para garantir segurança adequada.
 */
export const securityHeaders = {
  // Força HTTPS por 1 ano
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
  
  // Previne clickjacking
  'X-Frame-Options': 'DENY',
  
  // Previne MIME type sniffing
  'X-Content-Type-Options': 'nosniff',
  
  // Política de referrer
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  
  // Desabilita APIs sensíveis do navegador
  'Permissions-Policy': 'geolocation=(), microphone=(), camera=()',
  
  // Content Security Policy básica para APIs JSON
  'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
};

/**
 * CORS Headers padrão - Configurado para permitir todas as origens
 * durante desenvolvimento. Em produção, configure a whitelist no
 * painel do Supabase.
 * 
 * PRODUÇÃO: Restrito ao domínio brain.thebakery.com
 * Funções externas (N8N, MCP, webhooks) mantêm seus próprios CORS com '*'.
 */
export const corsHeaders = {
  'Access-Control-Allow-Origin': 'https://brain.thebakery.com',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-csrf-token, x-opaque-token, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
};

/**
 * CORS Headers para funções externas (N8N, MCP, webhooks)
 * Mantém '*' para permitir chamadas de integrações externas.
 */
export const externalCorsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-csrf-token, x-opaque-token',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
};

/**
 * Combina CORS headers com Security headers
 * Use esta função para obter todos os headers necessários
 */
export function getAllSecurityHeaders(): Record<string, string> {
  return {
    ...corsHeaders,
    ...securityHeaders,
  };
}

/**
 * Cria resposta de erro padronizada com headers de segurança
 */
export function createErrorResponse(
  message: string, 
  status: number = 500
): Response {
  return new Response(
    JSON.stringify({ 
      success: false, 
      error: message 
    }),
    {
      status,
      headers: { 
        ...getAllSecurityHeaders(), 
        'Content-Type': 'application/json' 
      },
    }
  );
}

/**
 * Cria resposta de sucesso padronizada com headers de segurança
 */
export function createSuccessResponse<T>(
  data: T, 
  status: number = 200
): Response {
  return new Response(
    JSON.stringify({ 
      success: true, 
      ...data 
    }),
    {
      status,
      headers: { 
        ...getAllSecurityHeaders(), 
        'Content-Type': 'application/json' 
      },
    }
  );
}

/**
 * Cria resposta para requisições OPTIONS (CORS preflight)
 */
export function createOptionsResponse(): Response {
  return new Response(null, { 
    headers: getAllSecurityHeaders() 
  });
}

/**
 * Valida que campos obrigatórios estão presentes no payload
 */
export function validateRequiredFields(
  payload: Record<string, any>, 
  requiredFields: string[]
): { valid: boolean; missingFields: string[] } {
  const missingFields = requiredFields.filter(
    field => payload[field] === undefined || payload[field] === null
  );
  
  return {
    valid: missingFields.length === 0,
    missingFields,
  };
}

/**
 * Sanitiza string para evitar XSS
 * Remove tags HTML básicas - para sanitização completa, use DOMPurify no front
 */
export function sanitizeString(input: string): string {
  if (typeof input !== 'string') return '';
  return input
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#x27;')
    .replace(/\//g, '&#x2F;');
}

/**
 * Valida formato de UUID
 */
export function isValidUUID(value: string): boolean {
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  return uuidRegex.test(value);
}

/**
 * Valida formato de email
 */
export function isValidEmail(email: string): boolean {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(email);
}

/**
 * Limita tamanho de string para prevenir ataques de payload grande
 */
export function truncateString(input: string, maxLength: number = 10000): string {
  if (typeof input !== 'string') return '';
  return input.slice(0, maxLength);
}

/**
 * Log seguro - não expõe dados sensíveis
 * Usa mascaramento para emails e trunca dados longos
 */
export function secureLog(
  message: string, 
  data?: Record<string, any>
): void {
  if (!data) {
    console.log(message);
    return;
  }

  const sanitizedData: Record<string, any> = {};
  
  for (const [key, value] of Object.entries(data)) {
    // Nunca logar senhas, tokens ou chaves
    if (key.toLowerCase().includes('password') || 
        key.toLowerCase().includes('token') || 
        key.toLowerCase().includes('key') ||
        key.toLowerCase().includes('secret')) {
      sanitizedData[key] = '[REDACTED]';
      continue;
    }
    
    // Mascarar emails (mostrar apenas domínio)
    if (key.toLowerCase().includes('email') && typeof value === 'string') {
      const parts = value.split('@');
      if (parts.length === 2) {
        sanitizedData[key] = `***@${parts[1]}`;
      } else {
        sanitizedData[key] = '[INVALID_EMAIL]';
      }
      continue;
    }
    
    // Truncar strings longas
    if (typeof value === 'string' && value.length > 100) {
      sanitizedData[key] = value.substring(0, 100) + '...';
      continue;
    }
    
    sanitizedData[key] = value;
  }
  
  console.log(message, sanitizedData);
}
