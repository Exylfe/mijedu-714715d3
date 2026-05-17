// Memory-safe local cache with 48h TTL.
// Stores only JSON-serializable data. Never raw blobs/base64.
import { get, set, del, keys } from 'idb-keyval';

const TTL_MS = 1000 * 60 * 60 * 48; // 2 days
const PREFIX = 'mijedu:cache:';

interface Entry<T> { data: T; ts: number }

export async function getCached<T>(key: string): Promise<T | null> {
  try {
    const entry = (await get(PREFIX + key)) as Entry<T> | undefined;
    if (!entry) return null;
    if (Date.now() - entry.ts > TTL_MS) {
      await del(PREFIX + key);
      return null;
    }
    return entry.data;
  } catch {
    return null;
  }
}

export async function setCached<T>(key: string, data: T): Promise<void> {
  try {
    await set(PREFIX + key, { data, ts: Date.now() } as Entry<T>);
  } catch {
    /* quota or unsupported — silently ignore */
  }
}

export async function purgeExpired(): Promise<void> {
  try {
    const ks = await keys();
    const now = Date.now();
    await Promise.all(
      ks
        .filter((k) => typeof k === 'string' && (k as string).startsWith(PREFIX))
        .map(async (k) => {
          const entry = (await get(k)) as Entry<unknown> | undefined;
          if (!entry || now - entry.ts > TTL_MS) await del(k);
        })
    );
  } catch {
    /* ignore */
  }
}
