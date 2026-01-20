/**
 * useSecureAuth - Hook para autenticação segura com arquitetura Keyless
 * 
 * Este hook integra o secureAuth com React Context, mantendo compatibilidade
 * com o useAuth existente mas usando tokens opacos em vez de JWTs expostos.
 * 
 * Características:
 * - Tokens opacos (frontend nunca vê o JWT real)
 * - Proteção CSRF automática
 * - Validação de sessão periódica
 * - Refresh automático de tokens
 */

import { createContext, useContext, useEffect, useState, ReactNode, useCallback, useRef } from 'react';
import { secureAuth } from '@/lib/secureClient';
import { supabase } from '@/integrations/supabase/client';

interface SecureAuthContextType {
  userId: string | null;
  isAuthenticated: boolean;
  loading: boolean;
  userRoles: string[];
  rolesLoading: boolean;
  signIn: (email: string, password: string) => Promise<{ error: string | null }>;
  signOut: () => Promise<void>;
  isAdmin: () => boolean;
  validateSession: () => Promise<boolean>;
  refreshSession: () => Promise<boolean>;
}

const SecureAuthContext = createContext<SecureAuthContextType | undefined>(undefined);

interface SecureAuthProviderProps {
  children: ReactNode;
}

// Intervalo para validação periódica da sessão (5 minutos)
const SESSION_VALIDATION_INTERVAL = 5 * 60 * 1000;

// Intervalo para refresh de tokens (25 minutos - antes de expirar)
const TOKEN_REFRESH_INTERVAL = 25 * 60 * 1000;

export function SecureAuthProvider({ children }: SecureAuthProviderProps) {
  const [userId, setUserId] = useState<string | null>(null);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [loading, setLoading] = useState(true);
  const [userRoles, setUserRoles] = useState<string[]>([]);
  const [rolesLoading, setRolesLoading] = useState(false);
  
  const validationIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const refreshIntervalRef = useRef<NodeJS.Timeout | null>(null);

  // Buscar roles do usuário
  const fetchUserRoles = useCallback(async (uid: string) => {
    setRolesLoading(true);
    try {
      // Usar o cliente Supabase diretamente para roles (não precisa de proxy)
      // pois a tabela user_roles tem RLS que permite leitura
      const { data, error } = await supabase
        .from('user_roles')
        .select('role')
        .eq('user_id', uid);

      if (error) {
        console.error('Error fetching user roles:', error);
        setUserRoles([]);
      } else {
        setUserRoles(data?.map(r => r.role) || []);
      }
    } catch (error) {
      console.error('Error fetching user roles:', error);
      setUserRoles([]);
    } finally {
      setRolesLoading(false);
    }
  }, []);

  // Validar sessão
  const validateSession = useCallback(async (): Promise<boolean> => {
    const result = await secureAuth.validateSession();
    
    if (result.valid && result.userId) {
      setIsAuthenticated(true);
      setUserId(result.userId);
      return true;
    }
    
    setIsAuthenticated(false);
    setUserId(null);
    setUserRoles([]);
    return false;
  }, []);

  // Refresh de sessão
  const refreshSession = useCallback(async (): Promise<boolean> => {
    const success = await secureAuth.refreshSession();
    
    if (!success) {
      setIsAuthenticated(false);
      setUserId(null);
      setUserRoles([]);
    }
    
    return success;
  }, []);

  // Inicialização
  useEffect(() => {
    let mounted = true;

    const initialize = async () => {
      // Verificar se há tokens armazenados
      if (secureAuth.isAuthenticated()) {
        const result = await secureAuth.validateSession();
        
        if (mounted && result.valid && result.userId) {
          setIsAuthenticated(true);
          setUserId(result.userId);
          fetchUserRoles(result.userId);
        }
      }
      
      if (mounted) {
        setLoading(false);
      }
    };

    initialize();

    return () => {
      mounted = false;
    };
  }, [fetchUserRoles]);

  // Setup de validação e refresh periódicos
  useEffect(() => {
    if (isAuthenticated) {
      // Validação periódica
      validationIntervalRef.current = setInterval(() => {
        validateSession();
      }, SESSION_VALIDATION_INTERVAL);

      // Refresh periódico
      refreshIntervalRef.current = setInterval(() => {
        refreshSession();
      }, TOKEN_REFRESH_INTERVAL);
    }

    return () => {
      if (validationIntervalRef.current) {
        clearInterval(validationIntervalRef.current);
      }
      if (refreshIntervalRef.current) {
        clearInterval(refreshIntervalRef.current);
      }
    };
  }, [isAuthenticated, validateSession, refreshSession]);

  // Sign in
  const signIn = useCallback(async (email: string, password: string): Promise<{ error: string | null }> => {
    setLoading(true);
    
    try {
      const result = await secureAuth.signIn(email, password);
      
      if (result.success) {
        // Validar a sessão recém-criada para obter o userId
        const validation = await secureAuth.validateSession();
        
        if (validation.valid && validation.userId) {
          setIsAuthenticated(true);
          setUserId(validation.userId);
          fetchUserRoles(validation.userId);
          setLoading(false);
          return { error: null };
        }
      }
      
      setLoading(false);
      return { error: result.error || 'Login failed' };
    } catch (error: any) {
      setLoading(false);
      return { error: error.message };
    }
  }, [fetchUserRoles]);

  // Sign out
  const signOut = useCallback(async () => {
    await secureAuth.signOut();
    setIsAuthenticated(false);
    setUserId(null);
    setUserRoles([]);
  }, []);

  // Check if admin
  const isAdmin = useCallback(() => {
    return userRoles.includes('admin');
  }, [userRoles]);

  const value: SecureAuthContextType = {
    userId,
    isAuthenticated,
    loading,
    userRoles,
    rolesLoading,
    signIn,
    signOut,
    isAdmin,
    validateSession,
    refreshSession,
  };

  return (
    <SecureAuthContext.Provider value={value}>
      {children}
    </SecureAuthContext.Provider>
  );
}

export function useSecureAuth() {
  const context = useContext(SecureAuthContext);
  if (context === undefined) {
    throw new Error('useSecureAuth must be used within a SecureAuthProvider');
  }
  return context;
}

/**
 * Hook para verificar qual provider de auth usar
 * Retorna true se deve usar SecureAuth (arquitetura keyless)
 */
export function useSecureMode(): boolean {
  // TODO: Implementar feature flag ou variável de ambiente
  // Por enquanto, retorna false para manter compatibilidade
  return false;
}
