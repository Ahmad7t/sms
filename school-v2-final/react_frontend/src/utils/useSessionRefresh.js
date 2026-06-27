// utils/useSessionRefresh.js — Silent session refresh (Improvement #13)
// Refreshes session 5 min before expiry so users don't lose unsaved work.

import { useEffect, useRef } from 'react';
import { _sessionStore } from './session.js';

export function useSessionRefresh(api, sessionData) {
  const timerRef = useRef(null);

  useEffect(() => {
    if (!sessionData || !sessionData.expiresAt) return; // persistent session

    function scheduleRefresh() {
      const expiresAt = new Date(sessionData.expiresAt).getTime();
      const now = Date.now();
      const msUntilExpiry = expiresAt - now;
      const refreshAt = msUntilExpiry - 5 * 60 * 1000; // 5 min before

      if (refreshAt <= 0) return; // already expired or too close

      clearTimeout(timerRef.current);
      timerRef.current = setTimeout(async () => {
        try {
          const r = await api.call('refreshSession', {});
          if (r && r.success && r.data && r.data.expiresAt) {
            // Update session store with new expiry
            if (_sessionStore.session) {
              _sessionStore.session = Object.assign({}, _sessionStore.session, { expiresAt: r.data.expiresAt });
            }
            // Schedule next refresh
            sessionData.expiresAt = r.data.expiresAt;
            scheduleRefresh();
          }
        } catch (e) {
          // silent — session expiry will be caught by API error handling
        }
      }, refreshAt);
    }

    scheduleRefresh();
    return () => clearTimeout(timerRef.current);
  }, [api, sessionData]);
}
