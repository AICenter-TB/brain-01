/**
 * Microsoft Authentication Library (MSAL) Configuration
 * 
 * Configura o MSAL.js para autenticação com Microsoft Entra ID.
 * Usado para autenticar usuários no Copilot Studio Agent.
 */

import { Configuration, LogLevel } from '@azure/msal-browser';

// Client ID do App Registration no Azure (público, não é segredo)
const MICROSOFT_CLIENT_ID = '69e3145f-9f15-4843-9b15-38e152e4bf11';
const MICROSOFT_TENANT_ID = '30b58c23-bd3c-497f-a30d-936294222a50';

export const msalConfig: Configuration = {
  auth: {
    clientId: MICROSOFT_CLIENT_ID,
    authority: `https://login.microsoftonline.com/${MICROSOFT_TENANT_ID}`,
    redirectUri: `${window.location.origin}/auth/callback`,
    postLogoutRedirectUri: window.location.origin,
  },
  cache: {
    cacheLocation: 'sessionStorage',
  },
  system: {
    loggerOptions: {
      logLevel: LogLevel.Warning,
      loggerCallback: (level, message, containsPii) => {
        if (containsPii) return;
        if (level === LogLevel.Error) {
          console.error('[MSAL]', message);
        }
      },
    },
  },
};

// Scopes para autenticação Microsoft
// Usa openid para login básico; o token é trocado pelo DL token na Edge Function
export const loginRequest = {
  scopes: ['openid', 'profile'],
};
