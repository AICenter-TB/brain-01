/**
 * useMicrosoftAuth - Hook para autenticação Microsoft via MSAL.js
 * 
 * Gerencia o ciclo de vida do token Microsoft para uso com o Copilot Studio Agent.
 * O token é adquirido silenciosamente quando possível, ou via popup quando necessário.
 * Resiliente: se o scope da API falhar, usa o token básico (openid/profile).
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

// Basic scopes for login (always work)
const basicScopes = { scopes: ['openid', 'profile'] };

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
        
        const accounts = instance.getAllAccounts();
        if (accounts.length > 0) {
          const activeAccount = accounts[0];
          setAccount(activeAccount);
          instance.setActiveAccount(activeAccount);
          
          // Tentar adquirir token com scope da API (SSO)
          try {
            const response = await instance.acquireTokenSilent({
              ...loginRequest,
              account: activeAccount,
            });
            setMicrosoftToken(response.accessToken);
            setIsAuthenticated(true);
            console.log('[MSAL] Silent token acquired with API scope');
          } catch {
            // Fallback: tentar com scopes básicos
            try {
              const response = await instance.acquireTokenSilent({
                ...basicScopes,
                account: activeAccount,
              });
              setMicrosoftToken(response.idToken || response.accessToken);
              setIsAuthenticated(true);
              console.log('[MSAL] Silent token acquired with basic scopes (fallback)');
            } catch {
              console.warn('[MSAL] Silent token acquisition failed, user needs to sign in');
              setIsAuthenticated(false);
            }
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

  // Sign in via popup
  const signIn = useCallback(async (): Promise<string | null> => {
    try {
      setIsLoading(true);
      setError(null);
      
      const instance = await getMsalInstance();
      
      // Check if already has accounts (silent first)
      const accounts = instance.getAllAccounts();
      if (accounts.length > 0) {
        // Try API scope silently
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
          // Try basic scope silently
          try {
            const silentResponse = await instance.acquireTokenSilent({
              ...basicScopes,
              account: accounts[0],
            });
            setAccount(silentResponse.account);
            instance.setActiveAccount(silentResponse.account);
            const token = silentResponse.idToken || silentResponse.accessToken;
            setMicrosoftToken(token);
            setIsAuthenticated(true);
            return token;
          } catch {
            // Proceed to popup
          }
        }
      }
      
      // Login via popup with basic scopes (always works)
      const loginResponse = await instance.loginPopup(basicScopes);
      
      if (loginResponse.account) {
        instance.setActiveAccount(loginResponse.account);
        setAccount(loginResponse.account);
        
        // Try to get token with API scope (for SSO with Copilot)
        try {
          const tokenResponse = await instance.acquireTokenSilent({
            ...loginRequest,
            account: loginResponse.account,
          });
          setMicrosoftToken(tokenResponse.accessToken);
          setIsAuthenticated(true);
          console.log('[MSAL] Got API-scoped token after login');
          return tokenResponse.accessToken;
        } catch {
          // API scope not available - use the login token (ID token)
          const token = loginResponse.idToken || loginResponse.accessToken;
          setMicrosoftToken(token);
          setIsAuthenticated(true);
          console.log('[MSAL] Using basic token after login (API scope unavailable)');
          return token;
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
        return await signIn();
      }

      // Try API scope first
      try {
        const response = await instance.acquireTokenSilent({
          ...loginRequest,
          account: activeAccount,
        });
        setMicrosoftToken(response.accessToken);
        return response.accessToken;
      } catch (silentError) {
        // Try basic scope
        try {
          const response = await instance.acquireTokenSilent({
            ...basicScopes,
            account: activeAccount,
          });
          const token = response.idToken || response.accessToken;
          setMicrosoftToken(token);
          return token;
        } catch {
          if (silentError instanceof InteractionRequiredAuthError) {
            const response = await instance.acquireTokenPopup(basicScopes);
            const token = response.idToken || response.accessToken;
            setMicrosoftToken(token);
            return token;
          }
          throw silentError;
        }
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
