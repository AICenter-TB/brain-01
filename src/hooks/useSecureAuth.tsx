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
 * - API compatível com useAuth para migração gradual
 */

import { createContext, useContext, useEffect, useState, ReactNode, useCallback, useRef } from 'react';
import { secureAuth } from '@/lib/secureClient';

// Tipos exportados para compatibilidade
export interface UserProfile {
  id: string;
  email: string | null;
  displayName: string | null;
  fotoPerfil: string | null;
  userRole: string | null;
  userType: string | null;
  cargo: string | null;
  systemRole: string;
}

interface SecureAuthContextType {
  // Compatibilidade com useAuth
  user: { id: string; email?: string } | null;
  session: { user: { id: string } } | null;
  userId: string | null;
  isAuthenticated: boolean;
  loading: boolean;
  userRoles: string[];
  rolesLoading: boolean;
  userProfile: UserProfile | null;
  
  // Métodos
  signIn: (email: string, password: string) => Promise<{ error: any }>;
  signOut: () => Promise<void>;
  isAdmin: () => boolean;
  validateSession: () => Promise<boolean>;
  refreshSession: () => Promise<boolean>;
}

const SecureAuthContext = createContext<SecureAuthContextType | undefined>(undefined);

interface SecureAuthProviderProps {
  children: ReactNode;
}

// Intervalo para validação periódica da sessão (2 minutos)
const SESSION_VALIDATION_INTERVAL = 2 * 60 * 1000;

// Intervalo para refresh de tokens (15 minutos - bem antes do JWT de 1h expirar)
// O Supabase JWT expira em 1 hora por padrão
const TOKEN_REFRESH_INTERVAL = 15 * 60 * 1000;

export function SecureAuthProvider({ children }: SecureAuthProviderProps) {
  const [userId, setUserId] = useState<string | null>(null);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [loading, setLoading] = useState(true);
  const [userRoles, setUserRoles] = useState<string[]>([]);
  const [rolesLoading, setRolesLoading] = useState(false);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  
  const validationIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const refreshIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const initRef = useRef(false);

  // Buscar roles do usuário usando dados do auth-proxy (arquitetura keyless)
  // Não fazemos chamadas diretas ao Supabase para evitar erros de RLS
  const setUserFromValidation = useCallback((validationData: {
    userId: string;
    user?: {
      id: string;
      email?: string;
      displayName?: string;
      fotoPerfil?: string | null;
      userRole?: string;
      userType?: string;
      cargo?: string | null;
      systemRole?: string;
    };
  }) => {
    const user = validationData.user;
    
    if (user) {
      const systemRole = user.systemRole || 'user';
      const roles: string[] = systemRole === 'admin' ? ['admin'] : ['user'];
      
      setUserRoles(roles);
      setUserProfile({
        id: validationData.userId,
        email: user.email || null,
        displayName: user.displayName || null,
        fotoPerfil: user.fotoPerfil || null,
        userRole: user.userRole || null,
        userType: user.userType || null,
        cargo: user.cargo || null,
        systemRole: systemRole,
      });
    } else {
      // Fallback mínimo
      setUserRoles(['user']);
      setUserProfile({
        id: validationData.userId,
        email: null,
        displayName: null,
        fotoPerfil: null,
        userRole: null,
        userType: null,
        cargo: null,
        systemRole: 'user',
      });
    }
    
    setRolesLoading(false);
  }, []);

  // Validar sessão (com tentativa de refresh automático se inválida)
  const validateSession = useCallback(async (): Promise<boolean> => {
    const result = await secureAuth.validateSession();
    
    if (result.valid && result.userId) {
      setIsAuthenticated(true);
      setUserId(result.userId);
      // Atualizar profile se veio do validate
      if (result.user) {
        setUserFromValidation({ userId: result.userId, user: result.user });
      }
      return true;
    }
    
    // Se foi erro transiente (rede, 5xx), NÃO deslogar
    if (result.transientError) {
      console.warn('[useSecureAuth] Transient validation error, keeping session alive');
      return isAuthenticated; // manter estado atual
    }
    
    // Se validação falhou, tentar refresh antes de deslogar
    console.log('[useSecureAuth] Validation failed, attempting refresh...');
    const refreshed = await secureAuth.refreshSession();
    
    if (refreshed) {
      // Revalidar após refresh
      const revalidation = await secureAuth.validateSession();
      if (revalidation.valid && revalidation.userId) {
        setIsAuthenticated(true);
        setUserId(revalidation.userId);
        setUserFromValidation({ userId: revalidation.userId, user: revalidation.user });
        console.log('[useSecureAuth] Session recovered after refresh');
        return true;
      }
    }
    
    // IMPORTANTE: Verificar se ainda temos tokens antes de deslogar
    // O refresh pode ter falhado por erro de rede, mas os tokens ainda são válidos
    if (secureAuth.isAuthenticated()) {
      console.warn('[useSecureAuth] Refresh failed but tokens still exist, keeping session');
      return isAuthenticated; // manter estado atual
    }
    
    // Sessão realmente expirou (tokens foram limpos)
    console.log('[useSecureAuth] Session truly expired, logging out');
    setIsAuthenticated(false);
    setUserId(null);
    setUserRoles([]);
    setUserProfile(null);
    return false;
  }, [setUserFromValidation, isAuthenticated]);

  // Refresh de sessão — NUNCA deslogar se falhar
  const refreshSession = useCallback(async (): Promise<boolean> => {
    const success = await secureAuth.refreshSession();
    
    if (!success) {
      // NÃO deslogar aqui! O refresh pode ter falhado por erro temporário
      // (rede, JWT expirado) mas o opaque token ainda é válido por 365 dias.
      // O validate periódico vai verificar se a sessão realmente expirou.
      console.warn('[useSecureAuth] Refresh failed, but NOT logging out (opaque token may still be valid)');
    }
    
    return success;
  }, []);

  // Inicialização - roda apenas uma vez
  useEffect(() => {
    if (initRef.current) return;
    initRef.current = true;
    
    let mounted = true;

    const initialize = async () => {
      // Verificar se há tokens armazenados
      if (secureAuth.isAuthenticated()) {
        setRolesLoading(true);
        const result = await secureAuth.validateSession();
        
        if (mounted && result.valid && result.userId) {
          setIsAuthenticated(true);
          setUserId(result.userId);
          // Usar dados do auth-proxy diretamente
          setUserFromValidation({ userId: result.userId, user: result.user });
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
  }, [setUserFromValidation]);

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
  const signIn = useCallback(async (email: string, password: string): Promise<{ error: any }> => {
    setLoading(true);
    setRolesLoading(true);
    
    try {
      const result = await secureAuth.signIn(email, password);
      
      if (result.success) {
        // Validar a sessão recém-criada para obter o userId e dados do usuário
        const validation = await secureAuth.validateSession();
        
        if (validation.valid && validation.userId) {
          setIsAuthenticated(true);
          setUserId(validation.userId);
          // Usar dados do auth-proxy diretamente
          setUserFromValidation({ userId: validation.userId, user: validation.user });
          setLoading(false);
          return { error: null };
        }
      }
      
      setRolesLoading(false);
      setLoading(false);
      return { error: { message: result.error || 'Login failed' } };
    } catch (error: any) {
      setRolesLoading(false);
      setLoading(false);
      return { error: { message: error.message } };
    }
  }, [setUserFromValidation]);

  // Sign out
  const signOut = useCallback(async () => {
    await secureAuth.signOut();
    setIsAuthenticated(false);
    setUserId(null);
    setUserRoles([]);
    setUserProfile(null);
  }, []);

  // Check if admin
  const isAdmin = useCallback(() => {
    return userRoles.includes('admin');
  }, [userRoles]);

  // Criar objetos compatíveis com useAuth
  const user = userId ? { id: userId, email: userProfile?.email || undefined } : null;
  const session = userId ? { user: { id: userId } } : null;

  const value: SecureAuthContextType = {
    user,
    session,
    userId,
    isAuthenticated,
    loading,
    userRoles,
    rolesLoading,
    userProfile,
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

// Helper para obter tokens armazenados
function getStoredTokens(): { opaqueToken: string; csrfToken: string } | null {
  const opaqueToken = localStorage.getItem('brainLink_opaque_token');
  const csrfToken = localStorage.getItem('brainLink_csrf_token');
  
  if (!opaqueToken || !csrfToken) {
    return null;
  }
  
  return { opaqueToken, csrfToken };
}

/**
 * Hook para verificar qual provider de auth usar
 * ATIVADO: Retorna true para usar SecureAuth (arquitetura keyless)
 */
export function useSecureMode(): boolean {
  // Arquitetura keyless ativada
  return true;
}
