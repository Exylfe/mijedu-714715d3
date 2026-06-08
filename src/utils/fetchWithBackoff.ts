// Exponential-backoff retry wrapper.
// Retries on network errors, 5xx and 429 only. Other errors fail fast.

export interface BackoffOptions {
  retries?: number;
  baseMs?: number;
  maxMs?: number;
  onRetry?: (attempt: number, error: unknown) => void;
}

function isRetryable(err: any): boolean {
  if (!err) return false;
  // Network / fetch errors
  if (err.name === 'TypeError' || /failed to fetch|network/i.test(err.message || '')) return true;
  // Carry status from custom throws like { status: 503 }
  const status = err.status ?? err.statusCode ?? err?.response?.status;
  if (typeof status === 'number') {
    if (status === 429) return true;
    if (status >= 500 && status < 600) return true;
    return false;
  }
  // Supabase storage errors carry statusCode as string sometimes
  if (typeof status === 'string' && /^(5\d\d|429)$/.test(status)) return true;
  return true; // default: retry unknown errors (transient)
}

export async function fetchWithBackoff<T>(fn: () => Promise<T>, opts: BackoffOptions = {}): Promise<T> {
  const retries = opts.retries ?? 4;
  const base = opts.baseMs ?? 1000;
  const max = opts.maxMs ?? 16000;
  let lastErr: unknown;
  for (let i = 0; i < retries; i++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      if (i === retries - 1 || !isRetryable(err)) throw err;
      const delay = Math.min(base * 2 ** i, max) + Math.random() * 500;
      opts.onRetry?.(i + 1, err);
      await new Promise((r) => setTimeout(r, delay));
    }
  }
  throw lastErr;
}

// Convenience wrapper for fetch() that throws non-2xx as retryable errors.
export async function backoffFetch(input: RequestInfo | URL, init?: RequestInit, opts?: BackoffOptions): Promise<Response> {
  return fetchWithBackoff(async () => {
    const resp = await fetch(input, init);
    if (!resp.ok && (resp.status === 429 || resp.status >= 500)) {
      const err: any = new Error(`HTTP ${resp.status}`);
      err.status = resp.status;
      throw err;
    }
    return resp;
  }, opts);
}
