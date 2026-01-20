-- ============================================
-- FASE 2: Arquitetura de Tokens Opacos (Keyless)
-- ============================================

-- 1. Criar tabela sessoes_opacas para gerenciar tokens opacos
-- Esta tabela armazena a relação entre tokens opacos (frontend) e JWTs reais (backend)
CREATE TABLE IF NOT EXISTS public.sessoes_opacas (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  
  -- Token opaco: string aleatória compartilhada com o frontend (INDEXADO para busca rápida)
  opaque_token TEXT NOT NULL UNIQUE,
  
  -- JWT real ou payload sensível guardado apenas no servidor
  access_token TEXT NOT NULL,
  
  -- Refresh token para renovação
  refresh_token TEXT,
  
  -- ID do usuário dono da sessão
  user_id UUID NOT NULL,
  
  -- Token CSRF para validação de requisições state-changing
  csrf_token TEXT NOT NULL,
  
  -- Browser fingerprint para validação adicional (opcional)
  browser_fingerprint TEXT,
  
  -- User Agent para auditoria
  user_agent TEXT,
  
  -- IP de origem (apenas para auditoria, não para bloqueio)
  ip_address INET,
  
  -- Controle de validade
  expires_at TIMESTAMPTZ NOT NULL,
  
  -- Flag de revogação
  is_revoked BOOLEAN NOT NULL DEFAULT false,
  
  -- Contador de tentativas falhas (para progressive delays)
  failed_attempts INTEGER NOT NULL DEFAULT 0,
  
  -- Último uso (para detecção de sessões abandonadas)
  last_used_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  
  -- Timestamps
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. Índices para performance
-- Índice principal para busca por token opaco (mais usado)
CREATE INDEX IF NOT EXISTS idx_sessoes_opacas_token ON public.sessoes_opacas(opaque_token) WHERE NOT is_revoked;

-- Índice para busca por usuário (listar sessões do usuário)
CREATE INDEX IF NOT EXISTS idx_sessoes_opacas_user ON public.sessoes_opacas(user_id) WHERE NOT is_revoked;

-- Índice para limpeza de tokens expirados
CREATE INDEX IF NOT EXISTS idx_sessoes_opacas_expires ON public.sessoes_opacas(expires_at) WHERE NOT is_revoked;

-- Índice para CSRF token
CREATE INDEX IF NOT EXISTS idx_sessoes_opacas_csrf ON public.sessoes_opacas(csrf_token) WHERE NOT is_revoked;

-- 3. RLS - SEGURANÇA CRÍTICA: Negar TUDO via API pública
-- Esta tabela NUNCA deve ser acessível via API do frontend
ALTER TABLE public.sessoes_opacas ENABLE ROW LEVEL SECURITY;

-- Policy que nega tudo - a tabela só é manipulada via service_role no backend
-- Não criar policies de SELECT/INSERT/UPDATE/DELETE para usuários autenticados

-- 4. Trigger para atualizar updated_at
CREATE OR REPLACE FUNCTION public.update_sessoes_opacas_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE TRIGGER trigger_sessoes_opacas_updated_at
  BEFORE UPDATE ON public.sessoes_opacas
  FOR EACH ROW
  EXECUTE FUNCTION public.update_sessoes_opacas_updated_at();

-- 5. Função para gerar token opaco seguro (64 caracteres hex)
CREATE OR REPLACE FUNCTION public.generate_opaque_token()
RETURNS TEXT AS $$
BEGIN
  -- Gera 32 bytes aleatórios e converte para hex (64 caracteres)
  RETURN encode(gen_random_bytes(32), 'hex');
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- 6. Função para gerar CSRF token (32 caracteres hex)
CREATE OR REPLACE FUNCTION public.generate_csrf_token()
RETURNS TEXT AS $$
BEGIN
  RETURN encode(gen_random_bytes(16), 'hex');
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- 7. Comentários de documentação
COMMENT ON TABLE public.sessoes_opacas IS 
'Tabela de sessões opacas para arquitetura Keyless.
SEGURANÇA CRÍTICA: Esta tabela NÃO deve ser acessível via API pública.
Toda manipulação ocorre via service_role no backend (Edge Functions internas).
Frontend armazena apenas opaque_token, nunca o access_token real.';

COMMENT ON COLUMN public.sessoes_opacas.opaque_token IS 
'Token opaco compartilhado com frontend. String aleatória sem significado.';

COMMENT ON COLUMN public.sessoes_opacas.access_token IS 
'JWT real do Supabase. NUNCA expor ao frontend.';

COMMENT ON COLUMN public.sessoes_opacas.csrf_token IS 
'Token CSRF para validar requisições POST/PUT/DELETE.';

COMMENT ON COLUMN public.sessoes_opacas.is_revoked IS 
'Flag de revogação. Tokens revogados são mantidos para auditoria.';