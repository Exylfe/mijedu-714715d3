// Shared AI provider layer for MIJEDU edge functions.
//
// Provider order (single place to change):
//   embeddings : OpenAI (text-embedding-3-small, 768d) -> Lovable AI Gateway
//   chat       : Gemini (OpenAI-compatible endpoint)   -> Lovable AI Gateway -> OpenAI
//
// Keeping the embedding model + dimensions identical between ingest and query
// is required — `library_chunks.embedding` vectors must stay comparable.

export const AI_GATEWAY = 'https://ai.gateway.lovable.dev/v1';
const OPENAI_API = 'https://api.openai.com/v1';
const GEMINI_OPENAI_API = 'https://generativelanguage.googleapis.com/v1beta/openai';

export const EMBED_MODEL = 'text-embedding-3-small';
export const EMBED_DIMENSIONS = 768;
export const GEMINI_CHAT_MODEL = 'gemini-1.5-flash';
export const GATEWAY_CHAT_MODEL = 'google/gemini-2.5-flash';
export const OPENAI_CHAT_MODEL = 'gpt-4o-mini';

const env = (k: string) => Deno.env.get(k) || '';

export class AIError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

/** Embed a batch of strings. Returns one 768-dim vector per input. */
export async function embedBatch(texts: string[]): Promise<number[][]> {
  const openaiKey = env('OPENAI_API_KEY');
  const attempts: Array<{ url: string; headers: Record<string, string>; model: string }> = [];

  if (openaiKey) {
    attempts.push({
      url: `${OPENAI_API}/embeddings`,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${openaiKey}` },
      model: EMBED_MODEL,
    });
  }
  const lovableKey = env('LOVABLE_API_KEY');
  if (lovableKey) {
    attempts.push({
      url: `${AI_GATEWAY}/embeddings`,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${lovableKey}` },
      model: `openai/${EMBED_MODEL}`,
    });
  }

  let lastStatus = 500;
  let lastMsg = 'No embedding provider configured';
  for (const a of attempts) {
    try {
      const resp = await fetch(a.url, {
        method: 'POST',
        headers: a.headers,
        body: JSON.stringify({ model: a.model, input: texts, dimensions: EMBED_DIMENSIONS }),
      });
      if (resp.ok) {
        const json = await resp.json();
        const vecs = (json?.data || []).map((d: { embedding: number[] }) => d.embedding);
        if (vecs.length === texts.length) return vecs;
        lastMsg = 'Embedding response malformed';
      } else {
        lastStatus = resp.status;
        lastMsg = (await resp.text().catch(() => '')).slice(0, 300) || `Embedding failed (${resp.status})`;
        console.error('Embedding provider failed', a.url, resp.status, lastMsg);
      }
    } catch (e) {
      lastMsg = String((e as Error)?.message || e);
      console.error('Embedding provider threw', a.url, lastMsg);
    }
  }
  throw new AIError(lastMsg, lastStatus);
}

/** Embed a single query string. Returns a 768-dim vector. */
export async function embedQuery(text: string): Promise<number[]> {
  const [vec] = await embedBatch([text]);
  return vec;
}


export interface ChatOptions {
  messages: Array<{ role: string; content: string }>;
  tools?: unknown[];
  maxTokens?: number;
}

/**
 * Streamed chat completion. Returns a Response whose body is an OpenAI-style
 * SSE stream (all three providers speak the same wire format).
 */
export async function chatStream(opts: ChatOptions): Promise<Response> {
  const geminiKey = env('GEMINI_API_KEY');
  const lovableKey = env('LOVABLE_API_KEY');
  const openaiKey = env('OPENAI_API_KEY');

  const attempts: Array<{ url: string; key: string; model: string; label: string }> = [];
  if (geminiKey) {
    attempts.push({ url: `${GEMINI_OPENAI_API}/chat/completions`, key: geminiKey, model: GEMINI_CHAT_MODEL, label: 'gemini' });
  }
  if (lovableKey) {
    attempts.push({ url: `${AI_GATEWAY}/chat/completions`, key: lovableKey, model: GATEWAY_CHAT_MODEL, label: 'gateway' });
  }
  if (openaiKey) {
    attempts.push({ url: `${OPENAI_API}/chat/completions`, key: openaiKey, model: OPENAI_CHAT_MODEL, label: 'openai' });
  }

  let lastStatus = 500;
  let lastMsg = 'AI service not configured';

  for (const a of attempts) {
    const body: Record<string, unknown> = {
      model: a.model,
      messages: opts.messages,
      stream: true,
    };
    if (opts.maxTokens) body.max_tokens = opts.maxTokens;
    // Tool calling is only reliable on the gateway/OpenAI paths.
    if (opts.tools && a.label !== 'gemini') body.tools = opts.tools;

    try {
      const resp = await fetch(a.url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${a.key}` },
        body: JSON.stringify(body),
      });
      if (resp.ok && resp.body) return resp;
      lastStatus = resp.status;
      lastMsg = (await resp.text().catch(() => '')).slice(0, 300) || `Chat failed (${resp.status})`;
      console.error('Chat provider failed', a.label, resp.status, lastMsg);
    } catch (e) {
      lastMsg = String((e as Error)?.message || e);
      console.error('Chat provider threw', a.label, lastMsg);
    }
  }

  throw new AIError(lastMsg, lastStatus);
}

/** Free-tier AI Tutor cap. */
export const DAILY_TUTOR_LIMIT = 3;
export const DAY_SECONDS = 24 * 60 * 60;

/**
 * Consumes one of the caller's daily tutor questions.
 * Fails CLOSED — a cost cap must not be bypassable by an RPC outage.
 * Super admins are exempt.
 */
// deno-lint-ignore no-explicit-any
export async function consumeDailyTutorQuota(userClient: any, serviceClient: any, userId: string) {
  try {
    const { data: isSuper } = await serviceClient.rpc('is_super_admin', { _user_id: userId });
    if (isSuper === true) return { allowed: true, used: 0, remaining: DAILY_TUTOR_LIMIT, exempt: true };
  } catch {
    // not exempt; continue to the cap
  }

  const { data, error } = await userClient.rpc('ai_usage_tick', {
    p_scope: 'tutor:day',
    p_limit: DAILY_TUTOR_LIMIT,
    p_window_seconds: DAY_SECONDS,
  });
  if (error) {
    console.error('Daily quota check failed (failing closed):', error.message);
    return { allowed: false, used: DAILY_TUTOR_LIMIT, remaining: 0, exempt: false, unavailable: true };
  }
  const used = Number(data?.[0]?.current_count ?? DAILY_TUTOR_LIMIT);
  const allowed = data?.[0]?.allowed !== false;
  return { allowed, used, remaining: Math.max(0, DAILY_TUTOR_LIMIT - used), exempt: false };
}

export const DAILY_LIMIT_MESSAGE =
  `You've used your ${DAILY_TUTOR_LIMIT} free questions today. Come back tomorrow!`;
