/**
 * useMicrosoftAuth - Hook para autenticação Microsoft via MSAL.js
 * 
 * Gerencia o ciclo de vida do token Microsoft para uso com o Copilot Studio Agent.
 * Usa o escopo https://graph.microsoft.com/.default para SSO com o agente.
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
        const accounts = instance.getAllAccounts();

        if (accounts.length > 0) {
          const activeAccount = accounts[0];
          setAccount(activeAccount);
          instance.setActiveAccount(activeAccount);

          try {
            const response = await instance.acquireTokenSilent({
              ...loginRequest,
              account: activeAccount,
            });
            setMicrosoftToken(response.accessToken);
            setIsAuthenticated(true);
            console.log('[MSAL] Silent token acquired with Graph scope');
          } catch {
            console.warn('[MSAL] Silent token failed, user needs to sign in');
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

  // Sign in via popup
  const signIn = useCallback(async (): Promise<string | null> => {
    try {
      setIsLoading(true);
      setError(null);

      const instance = await getMsalInstance();

      // Check existing accounts first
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
          // Proceed to popup
        }
      }

      // Login via popup with Graph scopes
      const loginResponse = await instance.loginPopup(loginRequest);

      if (loginResponse.account) {
        instance.setActiveAccount(loginResponse.account);
        setAccount(loginResponse.account);

        // The loginPopup with Graph scopes should return the token directly
        const token = loginResponse.accessToken;
        setMicrosoftToken(token);
        setIsAuthenticated(true);
        console.log('[MSAL] Got Graph-scoped token after login');
        return token;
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

      try {
        const response = await instance.acquireTokenSilent({
          ...loginRequest,
          account: activeAccount,
        });
        setMicrosoftToken(response.accessToken);
        return response.accessToken;
      } catch (silentError) {
        if (silentError instanceof InteractionRequiredAuthError) {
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
