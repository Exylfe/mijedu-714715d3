import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import type { RealtimeChannel } from '@supabase/supabase-js';

/**
 * Safe Realtime helpers.
 *
 * Goals:
 *  - prevent the "cannot add `postgres_changes` callbacks" crash by always
 *    using a unique channel name and wrapping subscribe in try/catch
 *  - guarantee cleanup even when removeChannel itself throws
 *  - centralize connection-drop / recovery toasts so they are throttled
 */

export function uniqueChannelName(scope: string): string {
  return `${scope}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function safeRemoveChannel(channel: RealtimeChannel | null | undefined): void {
  if (!channel) return;
  try {
    supabase.removeChannel(channel);
  } catch (err) {
    console.warn('[realtime] removeChannel failed', err);
  }
}

let lastDropToastAt = 0;
let lastRecoverToastAt = 0;
let isInDropState = false;
const TOAST_THROTTLE_MS = 10_000;

export function notifyConnectionDrop(detail?: string) {
  const now = Date.now();
  if (now - lastDropToastAt < TOAST_THROTTLE_MS) return;
  lastDropToastAt = now;
  isInDropState = true;
  toast.error('Connection lost', {
    description: detail || 'Trying to reconnect…',
    id: 'realtime-connection',
  });
}

export function notifyConnectionRecovered() {
  if (!isInDropState) return;
  const now = Date.now();
  if (now - lastRecoverToastAt < TOAST_THROTTLE_MS) return;
  lastRecoverToastAt = now;
  isInDropState = false;
  toast.success('Back online', { id: 'realtime-connection' });
}

/**
 * Best-effort reconnect of the Realtime socket. Used on tab/app resume.
 */
export function ensureRealtimeConnected() {
  try {
    const rt: any = (supabase as any).realtime;
    if (rt && typeof rt.isConnected === 'function' && !rt.isConnected()) {
      rt.connect?.();
    }
  } catch (err) {
    console.warn('[realtime] ensureRealtimeConnected failed', err);
  }
}

/**
 * Subscribe-status callback factory.
 * Wires CHANNEL_ERROR / TIMED_OUT / CLOSED to throttled toasts and
 * SUBSCRIBED to the recovery toast.
 */
export function makeStatusHandler(scope: string) {
  return (status: string) => {
    if (status === 'SUBSCRIBED') {
      notifyConnectionRecovered();
    } else if (
      status === 'CHANNEL_ERROR' ||
      status === 'TIMED_OUT' ||
      status === 'CLOSED'
    ) {
      console.warn(`[realtime:${scope}] status=${status}`);
      // Only show user-visible toast for hard errors, not normal CLOSED on unmount.
      if (status !== 'CLOSED') notifyConnectionDrop();
    }
  };
}
