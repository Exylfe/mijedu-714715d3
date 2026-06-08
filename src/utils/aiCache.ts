// Lightweight localStorage cache for AI chat answers.
// Avoids hitting the AI gateway for repeated/similar queries within 24h.

const KEY = 'mijedu_ai_cache_v1';
const TTL_MS = 24 * 60 * 60 * 1000;
const MAX_ENTRIES = 50;

export type Intent = 'homework_help' | 'book_search' | 'study_tips' | 'exam_prep' | 'general';

export interface CacheEntry {
  query: string;
  answer: string;
  intent: Intent;
  timestamp: number;
}

type Store = Record<string, CacheEntry>;

function read(): Store {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Store) : {};
  } catch {
    return {};
  }
}

function write(s: Store) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    // Quota exceeded — wipe and retry once.
    try { localStorage.removeItem(KEY); } catch {}
  }
}

export function normalizeQuery(q: string): string {
  return q.toLowerCase().trim().replace(/\s+/g, ' ').slice(0, 100);
}

export function cacheKey(query: string, scope?: string | null): string {
  return `${scope || 'global'}::${normalizeQuery(query)}`;
}

export function detectIntent(q: string): Intent {
  const s = q.toLowerCase();
  if (/\b(homework|assignment|solve|calculate|prove|derive)\b/.test(s)) return 'homework_help';
  if (/\b(book|reference|author|textbook|read|chapter)\b/.test(s)) return 'book_search';
  if (/\b(exam|test|past paper|revision|mock)\b/.test(s)) return 'exam_prep';
  if (/\b(study|memori[sz]e|focus|note|tip|technique)\b/.test(s)) return 'study_tips';
  return 'general';
}

export function getCached(query: string, scope?: string | null): CacheEntry | null {
  const store = read();
  const entry = store[cacheKey(query, scope)];
  if (!entry) return null;
  if (Date.now() - entry.timestamp > TTL_MS) return null;
  return entry;
}

export function setCached(query: string, answer: string, scope?: string | null, intent?: Intent) {
  if (!answer || answer.length < 4) return;
  const store = read();
  const key = cacheKey(query, scope);
  store[key] = {
    query: normalizeQuery(query),
    answer,
    intent: intent || detectIntent(query),
    timestamp: Date.now(),
  };
  // LRU evict
  const keys = Object.keys(store);
  if (keys.length > MAX_ENTRIES) {
    const sorted = keys.sort((a, b) => store[a].timestamp - store[b].timestamp);
    for (let i = 0; i < sorted.length - MAX_ENTRIES; i++) delete store[sorted[i]];
  }
  write(store);
}

export function clearCache() {
  try { localStorage.removeItem(KEY); } catch {}
}
