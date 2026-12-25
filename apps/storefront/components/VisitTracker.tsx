'use client';

import { useEffect } from 'react';
import { startHeartbeat, trackEvent } from '../lib/analytics';

export function VisitTracker() {
  useEffect(() => {
    trackEvent('page_view');
    return startHeartbeat();
  }, []);
  return null;
}
