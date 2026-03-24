/**
 * Hook de telemetria para a página BackOffice.
 * Registra eventos de interação: page_view, create_project_click, shortcut_click.
 * Usa a mesma infraestrutura de auth_logs via settings-api.
 */

import { useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { TokenManager } from '@/lib/secureClient';

type BackofficeEvent =
  | { type: 'backoffice_page_view' }
  | { type: 'backoffice_create_project_click' }
  | { type: 'backoffice_shortcut_click'; shortcut: string }
  | { type: 'backoffice_tab_change'; tab: string };

async function trackEvent(event: BackofficeEvent, userId: string | null, email: string | null): Promise<void> {
  try {
    const tokens = TokenManager.getTokens();

    const logPayload = {
      action: 'criar',
      entity: 'auth_logs',
      email: email || 'anonymous',
      event_type: event.type,
      user_id: userId || null,
      user_agent: navigator.userAgent,
      ip_address: null,
    };

    const headers: Record<string, string> = {};
    if (tokens) {
      headers['x-opaque-token'] = tokens.opaqueToken;
      headers['x-csrf-token'] = tokens.csrfToken;
    }

    await supabase.functions.invoke('settings-api', {
      body: logPayload,
      headers,
    });
  } catch {
    // Silently fail – telemetry should never block UX
  }
}

export function useBackofficeTelemetry(userId: string | null, email: string | null) {
  const trackPageView = useCallback(() => {
    trackEvent({ type: 'backoffice_page_view' }, userId, email);
  }, [userId, email]);

  const trackCreateProjectClick = useCallback(() => {
    trackEvent({ type: 'backoffice_create_project_click' }, userId, email);
  }, [userId, email]);

  const trackShortcutClick = useCallback((shortcut: string) => {
    trackEvent({ type: 'backoffice_shortcut_click', shortcut }, userId, email);
  }, [userId, email]);

  const trackTabChange = useCallback((tab: string) => {
    trackEvent({ type: 'backoffice_tab_change', tab }, userId, email);
  }, [userId, email]);

  return { trackPageView, trackCreateProjectClick, trackShortcutClick, trackTabChange };
}
