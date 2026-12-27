import React, { useEffect, useState } from 'react';
import api from '../services/api';

const POLL_INTERVAL_MS = 15000;

/**
 * Live frontend ↔ backend connection indicator.
 *
 * Performs a REAL request to `GET /api/health` (via the shared axios client)
 * on mount and then re-checks periodically. The connection state is never
 * hardcoded — it is derived only from what the backend actually replies.
 *
 *   ● green   = backend responded with {"status": "ok"}
 *   ● amber   = first check still in progress
 *   ● orange  = backend unreachable / non-ok
 */
export default function BackendStatus() {
  const [state, setState] = useState('waiting'); // 'waiting' | 'connected' | 'offline'

  useEffect(() => {
    let active = true;

    function check() {
      api
        .get('/health', { timeout: 5000 })
        .then((response) => {
          if (active) {
            setState(response.data && response.data.status === 'ok' ? 'connected' : 'offline');
          }
        })
        .catch(() => {
          if (active) setState('offline');
        });
    }

    check();
    const timer = setInterval(check, POLL_INTERVAL_MS);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  const label =
    state === 'connected' ? 'Backend connected'
    : state === 'offline' ? 'Backend offline'
    : 'Waiting for backend';

  return (
    <span className={`backend-status-pill ${state}`} role="status" aria-live="polite" title={label}>
      <span className="status-dot" />
      <span className="status-label">{label}</span>
    </span>
  );
}