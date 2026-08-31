import { useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';

/** A user counts as online when they were active in the last 2 minutes. */
export const ONLINE_WINDOW_MS = 2 * 60 * 1000;
const HEARTBEAT_MS = 60 * 1000;

export function isOnline(lastActiveAt?: string | null): boolean {
  if (!lastActiveAt) return false;
  const ts = new Date(lastActiveAt).getTime();
  if (Number.isNaN(ts)) return false;
  return Date.now() - ts < ONLINE_WINDOW_MS;
}

/**
 * Heartbeats the signed-in user's `last_active_at` every 60s while the app is
 * in the foreground. Paused when the tab/app is hidden to save mobile battery
 * and data.
 */
export function usePresence(userId?: string | null) {
  useEffect(() => {
    if (!userId) return;

    let timer: ReturnType<typeof setInterval> | null = null;
    let cancelled = false;

    const beat = async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        await supabase.rpc('update_last_active');
      } catch {
        // presence is best-effort — never surface an error
      }
    };

    const start = () => {
      if (cancelled || timer) return;
      void beat();
      timer = setInterval(beat, HEARTBEAT_MS);
    };

    const stop = () => {
      if (timer) { clearInterval(timer); timer = null; }
    };

    const onVisibility = () => {
      if (document.visibilityState === 'visible') start();
      else stop();
    };

    start();
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('focus', start);

    return () => {
      cancelled = true;
      stop();
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('focus', start);
    };
  }, [userId]);
}
