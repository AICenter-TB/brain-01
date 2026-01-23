/**
 * Hook para rastrear acesso às páginas (event_type: page_access)
 * 
 * Registra automaticamente quando o usuário acessa uma página.
 * Envia dados como: rota, título, se está logado, user_id, etc.
 */

import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { TokenManager } from '@/lib/secureClient';

interface PageAccessData {
  userId: string | null;
  email: string | null;
  isAuthenticated: boolean;
  route: string;
  pageTitle: string;
}

/**
 * Registra um evento de acesso à página via settings-api
 */
async function logPageAccess(data: PageAccessData): Promise<void> {
  try {
    const tokens = TokenManager.getTokens();
    
    // Preparar dados do log
    const logPayload = {
      action: 'criar',
      entity: 'auth_logs',
      email: data.email || 'anonymous',
      event_type: 'page_access',
      user_id: data.userId || null,
      user_agent: navigator.userAgent,
      // Metadata adicional no campo ip_address (será interpretado como JSON no backend se necessário)
      ip_address: null, // Será preenchido pelo backend se possível
    };

    // Se tiver tokens, usar a API autenticada
    if (tokens) {
      await supabase.functions.invoke('settings-api', {
        body: logPayload,
        headers: {
          'x-opaque-token': tokens.opaqueToken,
          'x-csrf-token': tokens.csrfToken,
        },
      });
    } else {
      // Para usuários não autenticados, fazer chamada direta (sem tokens)
      await supabase.functions.invoke('settings-api', {
        body: logPayload,
      });
    }
  } catch (error) {
    // Silenciosamente falhar - não queremos interromper a navegação do usuário
    console.debug('[PageAccessTracker] Failed to log page access:', error);
  }
}

/**
 * Hook para rastrear automaticamente acesso às páginas
 */
export function usePageAccessTracker(
  userId: string | null,
  email: string | null,
  isAuthenticated: boolean
): void {
  const location = useLocation();
  const lastTrackedPath = useRef<string | null>(null);

  useEffect(() => {
    // Evitar registrar a mesma página múltiplas vezes em seguida
    if (lastTrackedPath.current === location.pathname) {
      return;
    }

    lastTrackedPath.current = location.pathname;

    // Gerar título amigável da página
    const pageTitle = getPageTitle(location.pathname);

    // Registrar acesso
    logPageAccess({
      userId,
      email,
      isAuthenticated,
      route: location.pathname,
      pageTitle,
    });
  }, [location.pathname, userId, email, isAuthenticated]);
}

/**
 * Retorna um título amigável para a rota
 */
function getPageTitle(pathname: string): string {
  const routeTitles: Record<string, string> = {
    '/': 'Home',
    '/auth': 'Login',
    '/backoffice': 'Back Office',
    '/conhecimento': 'Knowledge Management',
    '/projects': 'Projects Dashboard',
    '/my-projects': 'My Projects',
    '/filling-guide': 'Filling Guide',
    '/pm-dashboard': 'PM Dashboard',
    '/marketing': 'Marketing Dashboard',
    '/admin': 'Admin Panel',
  };

  // Verificar rota exata
  if (routeTitles[pathname]) {
    return routeTitles[pathname];
  }

  // Verificar padrões dinâmicos
  if (pathname.startsWith('/projects/') && pathname.includes('/mindmap')) {
    return 'Mind Map';
  }
  if (pathname.startsWith('/projects/') && pathname.includes('/kanban')) {
    return 'Kanban Board';
  }
  if (pathname.startsWith('/projects/') && pathname.includes('/messages')) {
    return 'Project Messages';
  }
  if (pathname.startsWith('/projects/') && pathname.includes('/setup')) {
    return 'Project Setup';
  }
  if (pathname.startsWith('/projects/new')) {
    return 'New Project';
  }
  if (pathname.startsWith('/projects/')) {
    return 'Project Details';
  }
  if (pathname.startsWith('/documents/')) {
    return 'Document View';
  }

  return 'Unknown Page';
}
