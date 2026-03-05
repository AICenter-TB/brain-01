/**
 * useMicrosoftAuth - Hook para autenticação Microsoft via MSAL.js
 * 
 * Gerencia o ciclo de vida do token Microsoft para uso com o Copilot Studio Agent.
 * O token é adquirido silenciosamente quando possível, ou via popup quando necessário.
 */

import { useState, useEffect, useCallback, useRef } from 'react';
import { PublicClientApplication, InteractionRequiredAuthError, AccountInfo } from '@azure/msal-browser';
import { msalConfig, loginRequest } from '@/lib/msalConfig';

interface MicrosoftAuthState {
  isAuthenticated: boolean;
  isLoading: boolean;
  microsoftToken: string | null;
  account: AccountInfo | null;
  error: string | null;
  signIn: () => Promise<string | null>;
  signOut: () => Promise<void>;
  getToken: () => Promise<string | null>;
}

// Singleton MSAL instance
let msalInstance: PublicClientApplication | null = null;
let msalInitPromise: Promise<void> | null = null;

async function getMsalInstance(): Promise<PublicClientApplication> {
  if (!msalInstance) {
    msalInstance = new PublicClientApplication(msalConfig);
    msalInitPromise = msalInstance.initialize();
  }
  if (msalInitPromise) {
    await msalInitPromise;
    msalInitPromise = null;
  }
  return msalInstance;
}

export function useMicrosoftAuth(): MicrosoftAuthState {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [microsoftToken, setMicrosoftToken] = useState<string | null>(null);
  const [account, setAccount] = useState<AccountInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const initRef = useRef(false);

  // Inicializar e verificar sessão existente
  useEffect(() => {
    if (initRef.current) return;
    initRef.current = true;

    const init = async () => {
      try {
        const instance = await getMsalInstance();
        
        // Não chamar handleRedirectPromise pois usamos popup (evita no_token_request_cache_error)
        
        const accounts = instance.getAllAccounts();
        if (accounts.length > 0) {
          const activeAccount = accounts[0];
          setAccount(activeAccount);
          instance.setActiveAccount(activeAccount);
          
          // Tentar adquirir token silenciosamente
          try {
            const response = await instance.acquireTokenSilent({
              ...loginRequest,
              account: activeAccount,
            });
            setMicrosoftToken(response.accessToken);
            setIsAuthenticated(true);
          } catch (silentError) {
            // Token expirado, usuário precisará fazer login novamente
            console.warn('[MSAL] Silent token acquisition failed, user needs to sign in');
            setIsAuthenticated(false);
          }
        }
      } catch (err: any) {
        console.error('[MSAL] Initialization error:', err);
        setError(err.message);
      } finally {
        setIsLoading(false);
      }
    };

    init();
  }, []);

  // Sign in via popup - first login, then acquire token with correct scope
  const signIn = useCallback(async (): Promise<string | null> => {
    try {
      setIsLoading(true);
      setError(null);
      
      const instance = await getMsalInstance();
      
      // Check if already has accounts (silent first)
      const accounts = instance.getAllAccounts();
      if (accounts.length > 0) {
        try {
          const silentResponse = await instance.acquireTokenSilent({
            ...loginRequest,
            account: accounts[0],
          });
          setAccount(silentResponse.account);
          instance.setActiveAccount(silentResponse.account);
          setMicrosoftToken(silentResponse.accessToken);
          setIsAuthenticated(true);
          return silentResponse.accessToken;
        } catch {
          // Silent falhou, segue para popup
        }
      }
      
      // Login popup first (gets basic auth), then acquire token with API scope
      const loginResponse = await instance.loginPopup({
        scopes: ['openid', 'profile'],
      });
      
      if (loginResponse.account) {
        instance.setActiveAccount(loginResponse.account);
        setAccount(loginResponse.account);
        
        // Now acquire token with the API scope for Copilot
        try {
          const tokenResponse = await instance.acquireTokenSilent({
            ...loginRequest,
            account: loginResponse.account,
          });
          setMicrosoftToken(tokenResponse.accessToken);
          setIsAuthenticated(true);
          return tokenResponse.accessToken;
        } catch {
          // If silent fails, try popup for the API scope
          const tokenResponse = await instance.acquireTokenPopup(loginRequest);
          setMicrosoftToken(tokenResponse.accessToken);
          setIsAuthenticated(true);
          return tokenResponse.accessToken;
        }
      }
      
      return null;
    } catch (err: any) {
      console.error('[MSAL] Sign in error:', err);
      if (err.errorCode === 'user_cancelled') {
        return null;
      }
      setError(err.message);
      return null;
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Sign out
  const signOut = useCallback(async () => {
    try {
      const instance = await getMsalInstance();
      await instance.logoutPopup();
      setAccount(null);
      setMicrosoftToken(null);
      setIsAuthenticated(false);
    } catch (err: any) {
      console.error('[MSAL] Sign out error:', err);
    }
  }, []);

  // Get fresh token (silently or via popup)
  const getToken = useCallback(async (): Promise<string | null> => {
    try {
      const instance = await getMsalInstance();
      const activeAccount = instance.getActiveAccount();
      
      if (!activeAccount) {
        // Não autenticado, precisa fazer login
        return await signIn();
      }

      try {
        const response = await instance.acquireTokenSilent({
          ...loginRequest,
          account: activeAccount,
        });
        setMicrosoftToken(response.accessToken);
        return response.accessToken;
      } catch (silentError) {
        if (silentError instanceof InteractionRequiredAuthError) {
          // Token expirado, precisa interação do usuário
          const response = await instance.acquireTokenPopup(loginRequest);
          setMicrosoftToken(response.accessToken);
          return response.accessToken;
        }
        throw silentError;
      }
    } catch (err: any) {
      console.error('[MSAL] Get token error:', err);
      setError(err.message);
      return null;
    }
  }, [signIn]);

  return {
    isAuthenticated,
    isLoading,
    microsoftToken,
    account,
    error,
    signIn,
    signOut,
    getToken,
  };
}
