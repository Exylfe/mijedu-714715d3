import { supabase } from '@/integrations/supabase/client';

// ============================================================
// Error logging with storm protection.
//
//  - errors are batched into a queue and flushed in a single
//    INSERT every FLUSH_DELAY_MS (one `getUser()` per flush)
//  - the same error type+message is only persisted once per
//    DEDUPE_WINDOW_MS, so a repeating failure can't flood
//    `error_logs` with thousands of identical rows
//  - the queue is capped so a crash loop can't leak memory
// ============================================================

interface LogEntry {
  error_type: string;
  error_message: string;
  user_id?: string | null;
  user_agent: string;
  url: string;
}

const FLUSH_DELAY_MS = 1500;
const DEDUPE_WINDOW_MS = 30_000;
const MAX_QUEUE = 50;
const MAX_RECENT_KEYS = 200;

const queue: LogEntry[] = [];
let flushTimer: ReturnType<typeof setTimeout> | null = null;
const recentKeys = new Map<string, number>(); // dedupe key -> last seen at

function dedupeKey(type: string, message: string): string {
  return `${type}|${message.slice(0, 120)}`;
}

function scheduleFlush(): void {
  if (flushTimer) return;
  flushTimer = setTimeout(() => {
    flushTimer = null;
    void flushErrors();
  }, FLUSH_DELAY_MS);
}

async function flushErrors(): Promise<void> {
  if (queue.length === 0) return;
  const batch = queue.splice(0, queue.length);
  try {
    const { data: { user } } = await supabase.auth.getUser();
    await supabase.from('error_logs').insert(
      batch.map((e) => ({ ...e, user_id: user?.id ?? null }))
    );
  } catch {
    // Best-effort — a failed log must never crash or loop the app.
  }
}

export const logError = async (
  errorType: string,
  errorMessage: string,
  context?: Record<string, unknown>
) => {
  // Always keep the local console trace for debugging.
  console.error(`[${errorType}]`, errorMessage, context);

  try {
    // Dedupe error storms: skip the DB insert if this exact error just fired.
    const now = Date.now();
    const key = dedupeKey(errorType, errorMessage);
    const lastSeen = recentKeys.get(key);
    if (lastSeen && now - lastSeen < DEDUPE_WINDOW_MS) return;
    recentKeys.set(key, now);
    if (recentKeys.size > MAX_RECENT_KEYS) recentKeys.clear();

    queue.push({
      error_type: errorType,
      error_message: errorMessage.slice(0, 2000),
      // NOTE: `context` is deliberately NOT persisted — it can contain
      // user content/PII. It stays in console.error above for local debugging.
      user_agent: navigator.userAgent,
      url: window.location.href,
    });
    if (queue.length > MAX_QUEUE) queue.splice(0, queue.length - MAX_QUEUE);
    scheduleFlush();
  } catch {
    // Never let error logging crash the app.
  }
};

// Global unhandled error catcher
if (typeof window !== 'undefined') {
  window.addEventListener('error', (event) => {
    logError('UNHANDLED_ERROR', event.message, {
      filename: event.filename,
      lineno: event.lineno,
      colno: event.colno,
    });
  });

  window.addEventListener('unhandledrejection', (event) => {
    logError('UNHANDLED_PROMISE', String(event.reason), {
      type: 'promise_rejection',
    });
  });
}
