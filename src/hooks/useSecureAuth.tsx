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
import { supabase } from '@/integrations/supabase/client';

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
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  
  const validationIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const refreshIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const initRef = useRef(false);

  // Buscar roles do usuário via proxy (seguro)
  const fetchUserRoles = useCallback(async (uid: string) => {
    setRolesLoading(true);
    try {
      // Buscar via profiles-api para manter arquitetura keyless
      const tokens = getStoredTokens();
      if (!tokens) {
        setUserRoles([]);
        setRolesLoading(false);
        return;
      }

      const response = await fetch(
        `https://dmlbkuaohfxhresubrgo.supabase.co/functions/v1/profiles-api`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-opaque-token': tokens.opaqueToken,
            'x-csrf-token': tokens.csrfToken,
          },
          body: JSON.stringify({
            action: 'ler',
            id: uid,
          }),
        }
      );

      const result = await response.json();
      
      if (result.success && result.data) {
        // Extrair roles do perfil
        const profile = result.data;
        const roles: string[] = [];
        
        // Buscar system role via user_roles
        const rolesResponse = await supabase
          .from('user_roles')
          .select('role')
          .eq('user_id', uid);
        
        if (rolesResponse.data) {
          roles.push(...rolesResponse.data.map(r => r.role));
        }
        
        setUserRoles(roles);
        setUserProfile({
          id: uid,
          email: profile.email,
          displayName: profile.display_name,
          fotoPerfil: profile.foto_perfil,
          userRole: profile.user_role,
          userType: profile.user_type,
          cargo: profile.cargo,
          systemRole: roles.includes('admin') ? 'admin' : 'user',
        });
      } else {
        setUserRoles([]);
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
    setUserProfile(null);
    return false;
  }, []);

  // Refresh de sessão
  const refreshSession = useCallback(async (): Promise<boolean> => {
    const success = await secureAuth.refreshSession();
    
    if (!success) {
      setIsAuthenticated(false);
      setUserId(null);
      setUserRoles([]);
      setUserProfile(null);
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
        const result = await secureAuth.validateSession();
        
        if (mounted && result.valid && result.userId) {
          setIsAuthenticated(true);
          setUserId(result.userId);
          // Usar setTimeout para evitar deadlock
          setTimeout(() => {
            if (mounted) fetchUserRoles(result.userId!);
          }, 0);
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
  const signIn = useCallback(async (email: string, password: string): Promise<{ error: any }> => {
    setLoading(true);
    
    try {
      const result = await secureAuth.signIn(email, password);
      
      if (result.success) {
        // Validar a sessão recém-criada para obter o userId
        const validation = await secureAuth.validateSession();
        
        if (validation.valid && validation.userId) {
          setIsAuthenticated(true);
          setUserId(validation.userId);
          // Usar setTimeout para evitar deadlock
          setTimeout(() => {
            fetchUserRoles(validation.userId!);
          }, 0);
          setLoading(false);
          return { error: null };
        }
      }
      
      setLoading(false);
      return { error: { message: result.error || 'Login failed' } };
    } catch (error: any) {
      setLoading(false);
      return { error: { message: error.message } };
    }
  }, [fetchUserRoles]);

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
