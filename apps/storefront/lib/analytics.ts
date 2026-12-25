'use client';

import { AnalyticsEventType } from '@stoncrops/types';

function getSessionId(): string {
  if (typeof window === 'undefined') return '';
  let id = sessionStorage.getItem('sc_session_id');
  if (!id) {
    id = 'sc_' + crypto.randomUUID();
    sessionStorage.setItem('sc_session_id', id);
  }
  return id;
}

export function trackEvent(eventType: AnalyticsEventType, metadata?: Record<string, unknown>) {
  if (typeof window === 'undefined') return;

  const sessionId = getSessionId();
  const payload = {
    sessionId,
    eventType,
    pagePath: window.location.pathname,
    metadata: metadata || {},
  };

  try {
    fetch('/api/analytics/events', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }).catch(() => {});
  } catch {}
}

export function startHeartbeat(): () => void {
  if (typeof window === 'undefined') return () => {};

  const sessionId = getSessionId();
  const utmSource = new URLSearchParams(window.location.search).get('utm_source')?.slice(0, 100) || undefined;
  let referrer: string | undefined;
  try {
    const from = new URL(document.referrer);
    if (from.host !== window.location.host) referrer = from.origin;
  } catch {}
  const sendBeat = () => {
    try {
      fetch('/api/analytics/heartbeat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId, referrer, utmSource }),
      }).catch(() => {});
    } catch {}
  };

  // Immediate first beat
  sendBeat();

  // Send beat every 30 seconds
  const interval = setInterval(sendBeat, 30000);

  // Send final beacon on unload
  const onUnload = () => {
    try {
      navigator.sendBeacon(
        '/api/analytics/heartbeat',
        JSON.stringify({ sessionId, isClosing: true })
      );
    } catch {}
  };

  window.addEventListener('pagehide', onUnload);

  return () => {
    clearInterval(interval);
    window.removeEventListener('pagehide', onUnload);
  };
}
